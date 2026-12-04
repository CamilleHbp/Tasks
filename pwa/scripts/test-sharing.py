#!/usr/bin/env python3
"""Check shared tags using isolated accounts and real Tasks sync services."""
import argparse, os, json, time, sqlite3, subprocess, http.server, http.cookiejar, urllib.request, threading, uuid, tempfile, re
from pathlib import Path
root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description='Exercise tag sharing with four isolated Tasks servers and synthetic profiles.')
parser.add_argument('--emulator', help='Optional running test emulator with the local debug and instrumentation APKs installed.')
parser.add_argument("--browser", action="store_true", help="Accept a real invitation in Chromium.")
args = parser.parse_args()
if args.emulator and (not re.fullmatch('emulator-[0-9]+', args.emulator)):
    parser.error('select an emulator serial')
work = tempfile.TemporaryDirectory(prefix='tasks-sharing-')
stage = Path(work.name)
origin = 'http://127.0.0.1:18849'
env = dict(os.environ, SYNC_PROFILE_ORIGIN='http://127.0.0.1:18848', PUBLIC_ORIGIN=origin, MIGRATION_ORIGIN="https://tasks.example", ASSET_DIR=str(root / 'pwa/dist'), GOWORK='off')
names = ['alex', 'sam', 'jo', 'lee']
profiles = {}
routes = {}
children = []
logs = []

class Profiles(http.server.BaseHTTPRequestHandler):

    def do_POST(self):
        import base64
        data = json.loads(self.rfile.read(int(self.headers['content-length'])))
        if self.path.endswith('/identity'):
            result = {'account': routes.get(data['code'], '')}
        else:
            proof = json.loads(base64.b64decode(data['assertion']))
            result = profiles[proof['account']]
            if proof['action'] == 'search':
                result = {'people': [p for p in profiles.values() if p != result and p['handle'].startswith(proof['handle'])]}
        body = json.dumps(result).encode()
        self.send_response(200)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass

def wait(url):
    for i in range(250):
        try:
            urllib.request.urlopen(url + '/healthz', timeout=0.5).close()
            return
        except OSError:
            time.sleep(0.12)
    raise RuntimeError(url)

def start(args, name, env):
    log = open(stage / (name + '.log'), 'w')
    logs.append(log)
    children.append(subprocess.Popen(args, env=env, stdout=log, stderr=log))
try:
    for command, cwd in [(['go', 'build', '-o', str(stage / 'sync'), './cmd/server'], root / 'sync-engine'), (['go', 'test', '-c', '-o', str(stage / 'gateway-test'), '.'], root / 'pwa/server')]:
        subprocess.run(command, cwd=cwd, check=True)
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 18848), Profiles)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    entries = []
    codes = []
    for i, name in enumerate(names):
        port = 18850 + i
        up = 'http://127.0.0.1:' + str(port)
        directory = stage / name
        directory.mkdir()
        start([stage / 'sync'], name, dict(env, LISTEN_ADDR='127.0.0.1:' + str(port), DATA_DIR=str(directory)))
        wait(up)
        code = json.loads((directory / 'access-code.json').read_text())
        codes.append(code)
        with sqlite3.connect(directory / 'vervetwodo.sqlite') as db:
            account = next(iter(json.loads(db.execute("select value from meta where key='account'").fetchone()[0])['bundle']['members']))
        routes[code] = account
        profiles[account] = {'id': 'profile-' + name, 'handle': name, 'name': name.title()}
        entries.append({'Origin': up, 'Account': account})
    (stage / 'accounts.json').write_text(json.dumps(entries))
    start([stage / 'gateway-test', '-test.run', '^TestServeSharingFixture$', '-test.timeout', '45m'], 'gateway', dict(env, TASKS_SHARING_FIXTURE=str(stage)))
    wait(origin)
    clients = []
    for code in codes:
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

        def call(path, body, op=op):
            return json.load(op.open(urllib.request.Request(origin + '/api/' + path, data=json.dumps(body).encode(), headers={'Origin': origin, 'Content-Type': 'application/json'}), timeout=65))
        call('login', {'code': code})
        clients.append(call)
    alex = clients[0]
    ids = [str(uuid.uuid4()) for i in range(3)]
    task = str(uuid.uuid4())
    ops = []

    def put(id, kind, field, v):
        ops.append(dict(id=str(uuid.uuid4()), record=id, kind=kind, field=field, value=v, replaces=[]))
    for id, name in zip(ids, ['Errands', 'Garden', 'Private']):
        for field, v in dict(name=name, icon='tag', color='#385372', deleted='false').items():
            put(id, 'tag', field, v)
    for field, v in dict(title='Blue paint', tags=json.dumps(ids), completed='true', deleted='false').items():
        put(task, 'task', field, v)
    alex('apply', {'operations': ops})
    alex('check', {})
    for prefix in ['sa', ' @SA ']:
        matches = alex('sharing', dict(action='search', handle=prefix))['people']
        assert [(p['handle'], p['known']) for p in matches] == [('sam', False)]
    alex('sharing', dict(action='invite', tag=ids[0], handle='@sam'))
    alex('sharing', dict(action='invite', tag=ids[0], handle='SAM'))
    assert alex('sharing', dict(action='search', handle='sam'))['people'][0]['known']
    token = alex('sharing', dict(action='invite', tag=ids[1]))['code']
    sam, jo, unrelated = clients[1:]

    def until(read, predicate):
        for _ in range(100):
            result = read()
            if predicate(result):
                return result
            time.sleep(0.25)
        raise AssertionError('Sharing projection did not converge')

    def tasks(client):
        records = client('check', {})['state']['records']
        return [r for r in records if r['kind'] == 'task' and value(r, 'deleted') != 'true']

    def value(r, k):
        return next(iter(r['fields'].get(k, [])), {}).get('value', '')
    if args.emulator:
        assert any(i["name"] == "Errands" for i in sam("sharing", {"action": "list"})["invitations"])
        adb = [str(Path(os.environ.get('ANDROID_HOME', Path.home() / 'Library/Android/sdk')) / 'platform-tools/adb'), '-s', args.emulator]
        subprocess.run(adb + ['reverse', 'tcp:18849', 'tcp:18849'], check=True)
        result = subprocess.run(adb + ['shell', 'am', 'instrument', '-w', '-e', 'class', 'cn.super12138.todo.TagSharingUiTest', '-e', 'sharingOrigin', origin, '-e', 'accessCode', codes[1], '-e', 'invitation', token, 'studio.camille.vervetwodo.test/androidx.test.runner.AndroidJUnitRunner'], capture_output=True, text=True, timeout=420)
        print(result.stdout.replace(token, '[invitation]').replace(codes[1], '[test code]'))
        assert 'OK (1 test)' in result.stdout
        created = subprocess.check_output(adb + ['exec-out', 'run-as', 'studio.camille.vervetwodo',
                                                  'cat', 'cache/fixture-invitation'], text=True).strip()
        assert jo('sharing', dict(action='preview', code=created))['name'] == 'Android planning'
        received = unrelated('sharing', dict(action='list'))['invitations']
        assert any(i['name'] == 'Android planning' and i['inviter']['handle'] == 'sam' for i in received)
    else:
        incoming = sam('sharing', {'action': 'list'})['invitations']
        assert len(incoming) == 1 and incoming[0]['inviter']['handle'] == 'alex'
        sam('sharing', {'action': 'accept', 'invitation': incoming[0]['id']})
        preview = sam('sharing', {'action': 'preview', 'code': token})
        assert preview['name'] == 'Garden'
        sam('sharing', {'action': 'accept', 'code': token})
        both = until(lambda: tasks(sam), lambda rows: len(rows) == 1 and len(json.loads(value(rows[0], 'tags'))) == 2)
        assert value(both[0], 'completed') == 'true'
        groups = sam('sharing', {'action': 'list'})['tags']
        sam('sharing', {'action': 'leave', 'tag': next((k for k, v in groups.items() if v['name'] == 'Errands'))})
    if args.browser:
        invitation = alex("sharing", {"action":"invite","tag":ids[1]})["code"]
        browser_env = dict(env, TASKS_FIXTURE_URL=origin, TASKS_FIXTURE_INVITATION=invitation,
                           TASKS_FIXTURE_ACCESS=codes[2])
        subprocess.run(["npm","run","test:e2e","--","sharing.spec.ts","--grep","live workspace"],
                       cwd=root/"pwa", env=browser_env, check=True)
    else:
        alex('sharing', dict(action='invite', tag=ids[1], handle='jo'))
        incoming = jo('sharing', {'action': 'list'})['invitations']
        jo('sharing', dict(action='accept', invitation=incoming[0]['id']))
    rec = until(lambda: tasks(sam), lambda rows: len(rows) == 1 and len(json.loads(value(rows[0], 'tags'))) == 1)[0]
    sam('apply', {'operations': [dict(id=str(uuid.uuid4()), record=rec['id'], kind='task', field='title', value='Blue wall paint', replaces=[v['id'] for v in rec['fields']['title']])]})
    sam('check', {})
    until(lambda: tasks(jo), lambda rows: len(rows) == 1 and value(rows[0], 'title') == 'Blue wall paint')
    assert not tasks(unrelated)
    alex('sharing', dict(action='remove', tag=ids[1], task=task))
    until(lambda: tasks(sam), lambda rows: not rows)
    until(lambda: tasks(jo), lambda rows: not rows)
    alex('sharing', dict(action='remove', tag=ids[0], task=task))
    kept = until(lambda: tasks(alex), lambda rows: len(rows) == 1 and json.loads(value(rows[0], 'tags')) == [ids[2]])
    assert value(kept[0], 'title') == 'Blue wall paint'
    print('PASS: invitations, overlapping tags, completion, shared edits, departure, private retention and unrelated-account isolation.')
except BaseException:
    for log in logs:
        log.flush()
    if (stage / 'gateway.log').exists():
        print((stage / 'gateway.log').read_text()[-1600:])
    raise
finally:
    for child in children:
        child.terminate()
    for child in children:
        child.wait(timeout=10)
    for log in logs:
        log.close()
    work.cleanup()
