package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	core "github.com/CamilleHbp/sync-core"
)

type testReplica struct {
	profile sharingProfile
	people  []*testReplica
	ops     map[string]core.Operation
}

func newTestReplica(p string) *testReplica {
	return &testReplica{profile: sharingProfile{p, p, p}, ops: map[string]core.Operation{}}
}
func (r *testReplica) view() map[string]core.Record {
	out := map[string]core.Record{}
	for _, record := range core.Materialize(r.ops, nil, r.profile.ID).Records {
		out[record.ID] = record
	}
	return out
}
func (r *testReplica) edit(id, kind, field, value string) {
	old := r.view()[id]
	replace := []string{}
	for _, h := range old.Fields[field] {
		replace = append(replace, h.ID)
	}
	op := core.Operation{ID: core.RandomID(), Record: id, Kind: kind, Field: field, Value: value, Replaces: replace}
	r.ops[op.ID] = op
}
func (r *testReplica) Call(method, payload string) string {
	var result any
	switch method {
	case "profile":
		result = r.profile
		var in struct{ Action string }
		_ = json.Unmarshal([]byte(payload), &in)
		if in.Action == "search" {
			people := []sharingProfile{}
			for _, r := range r.people {
				people = append(people, r.profile)
			}
			result = map[string]any{"people": people}
		}
	case "apply":
		var b struct{ Operations []core.Operation }
		_ = json.Unmarshal([]byte(payload), &b)
		for _, op := range b.Operations {
			r.ops[op.ID] = op
		}
		result = struct{}{}
	default:
		result = map[string]any{"state": map[string]any{"authenticated": true, "records": core.Materialize(r.ops, nil, r.profile.ID).Records}}
	}
	raw, _ := json.Marshal(result)
	return string(raw)
}

// A newly created native tag is on the upstream server before the gateway's next pull.
type nativeTagReplica struct {
	*testReplica
	localTag string
}

func (r *nativeTagReplica) Call(method, payload string) string {
	if method == "sync" {
		r.edit(r.localTag, "tag", "name", "Android planning")
	}
	return r.testReplica.Call(method, payload)
}

func TestFirstNativeTagCanBeInvitedImmediately(t *testing.T) {
	replica := &nativeTagReplica{newTestReplica("sam"), core.RandomID()}
	g := &gateway{engine: replica}
	s := sharingService{path: t.TempDir() + "/sharing.json", gateways: []*gateway{g}}
	payload, _ := json.Marshal(shareRequest{Action: "invite", Tag: replica.localTag})
	req := httptest.NewRequest("POST", "/api/v1/sharing", strings.NewReader(string(payload)))
	res := httptest.NewRecorder()
	s.serve(g, replica.profile, res, req)
	var invitation struct{ Code string }
	if res.Code != 200 || json.Unmarshal(res.Body.Bytes(), &invitation) != nil || invitation.Code == "" {
		t.Fatalf("first native invitation failed: status %d", res.Code)
	}
}
func TestSharedTaskMembershipAndRetention(t *testing.T) {
	s := sharingService{path: t.TempDir() + "/sharing.json"}
	alice, bob, carol, dan := newTestReplica("alice"), newTestReplica("bob"), newTestReplica("carol"), newTestReplica("dan")
	for _, r := range []*testReplica{alice, bob, carol, dan} {
		s.gateways = append(s.gateways, &gateway{engine: r})
	}
	tag1, tag2, personal, task := core.RandomID(), core.RandomID(), core.RandomID(), core.RandomID()
	for _, tag := range []string{tag1, tag2, personal} {
		alice.edit(tag, "tag", "name", tag)
	}
	alice.edit(task, "task", "title", "Buy paint")
	alice.edit(task, "task", "completed", "true")
	tags, _ := json.Marshal([]string{tag1, tag2, personal})
	alice.edit(task, "task", "tags", string(tags))
	action := func(user int, recipient string, in shareRequest) any {
		t.Helper()
		d, err := s.load()
		if err != nil {
			t.Fatal(err)
		}
		g := s.gateways[user]
		p, _ := g.shareProfile()
		d.Profiles[p.ID] = p
		result, err := d.action(g, p.ID, recipient, in, time.Now())
		if err != nil {
			t.Fatal(err)
		}
		d.freezeDepartures()
		if err = core.AtomicJSON(s.path, d); err != nil {
			t.Fatal(err)
		}
		return result
	}
	grant := func(tag string, recipient int) {
		invite := action(0, "", shareRequest{Action: "invite", Tag: tag}).(map[string]string)
		action(recipient, "", shareRequest{Action: "preview", Code: invite["code"]})
		action(recipient, "", shareRequest{Action: "accept", Code: invite["code"]})
		action(recipient, "", shareRequest{Action: "accept", Code: invite["code"]})
	}
	settle := func() {
		t.Helper()
		for range 3 {
			if err := s.reconcile(); err != nil {
				t.Fatal(err)
			}
		}
	}
	grant(tag1, 1)
	grant(tag2, 2)
	settle()
	visible := func(r *testReplica) []core.Record {
		v := []core.Record{}
		for _, rec := range r.view() {
			if rec.Kind == "task" && rec.Value("deleted") != "true" {
				v = append(v, rec)
			}
		}
		return v
	}
	if len(visible(bob)) != 1 || len(visible(carol)) != 1 || len(visible(dan)) != 0 {
		t.Fatal("incorrect initial visibility")
	}
	b, c := visible(bob)[0], visible(carol)[0]
	bt := recordTags(b)[0]
	if b.Value("completed") != "true" || len(recordTags(b)) != 1 || slices.Contains(recordTags(c), personal) {
		t.Fatal("incorrect initial projection")
	}
	bob.edit(b.ID, "task", "title", "Buy blue paint")
	carol.edit(c.ID, "task", "completed", "false")
	settle()
	if alice.view()[task].Value("title") != "Buy blue paint" || visible(bob)[0].Value("completed") != "false" {
		t.Fatal("independent field edits lost")
	}
	action(1, "", shareRequest{Action: "remove", Tag: bt, Task: b.ID})
	settle()
	if len(visible(bob)) != 0 || len(visible(carol)) != 1 || !slices.Contains(recordTags(alice.view()[task]), personal) {
		t.Fatal("first removal lost other association")
	}
	// An offline client resubmits old fields and its old shared tag.
	bob.edit(b.ID, "task", "deleted", "false")
	bob.edit(b.ID, "task", "tags", b.Value("tags"))
	bob.edit(b.ID, "task", "title", "stale edit")
	settle()
	if len(visible(bob)) != 0 || visible(carol)[0].Value("title") != "Buy blue paint" {
		t.Fatal("departed editor wrote into group")
	}
	action(0, "", shareRequest{Action: "remove", Tag: tag2, Task: task})
	settle()
	if len(visible(carol)) != 0 || len(visible(alice)) != 1 || !slices.Equal(recordTags(visible(alice)[0]), []string{personal}) {
		t.Fatal("retention mismatch")
	}
	alice.edit(visible(alice)[0].ID, "task", "title", "Private")
	settle()
	if len(visible(dan)) != 0 || carol.view()[c.ID].Value("title") == "Private" {
		t.Fatal("private edit leaked")
	}
}
func TestSharingRejectsAmbiguousHandle(t *testing.T) {
	alice, sam, other := newTestReplica("alice"), newTestReplica("sam"), newTestReplica("other")
	alice.people = []*testReplica{sam, other}
	other.profile.Handle = sam.profile.Handle
	tag := core.RandomID()
	alice.edit(tag, "tag", "name", "Errands")
	g := &gateway{engine: alice}
	s := sharingService{
		path:     t.TempDir() + "/sharing.json",
		gateways: []*gateway{g, {engine: sam}, {engine: other}},
	}
	invite := func() *httptest.ResponseRecorder {
		payload := strings.NewReader(`{"action":"invite","tag":"` + tag + `","handle":" @SAM "}`)
		req := httptest.NewRequest(http.MethodPost, "/api/sharing", payload)
		res := httptest.NewRecorder()
		s.serve(g, alice.profile, res, req)
		return res
	}
	if res := invite(); res.Code != http.StatusServiceUnavailable {
		t.Fatalf("ambiguous handle returned %d: %s", res.Code, res.Body)
	}
	state, err := s.load()
	if err != nil {
		t.Fatal(err)
	}
	if len(state.Invitations) != 0 {
		t.Fatal("an invitation was saved for an ambiguous handle")
	}
	other.profile.Handle = "other"
	if res := invite(); res.Code != http.StatusOK {
		t.Fatalf("unique handle returned %d: %s", res.Code, res.Body)
	}
	state, err = s.load()
	if err != nil {
		t.Fatal(err)
	}
	if len(state.Invitations) != 1 {
		t.Fatalf("got %d invitations, want 1", len(state.Invitations))
	}
	for _, invitation := range state.Invitations {
		if invitation.Recipient != sam.profile.ID {
			t.Fatalf("invitation recipient = %q, want %q", invitation.Recipient, sam.profile.ID)
		}
	}
}

func TestSharingInvitationConstraints(t *testing.T) {
	s := sharingService{path: t.TempDir() + "/sharing.json"}
	d, _ := s.load()
	r := newTestReplica("alice")
	g := &gateway{engine: r}
	tag := core.RandomID()
	r.edit(tag, "tag", "name", "Errands")
	now := time.Now()
	code, err := d.action(g, "alice", "", shareRequest{Action: "invite", Tag: tag}, now)
	if err != nil {
		t.Fatal(err)
	}
	token := code.(map[string]string)["code"]
	for _, tc := range []struct {
		p, code string
		at      time.Time
	}{{"bob", token + "a", now}, {"bob", token, now.Add(7 * 24 * time.Hour)}} {
		if _, err := d.action(g, tc.p, "", shareRequest{Action: "accept", Code: tc.code}, tc.at); err == nil {
			t.Fatal("invalid invitation accepted")
		}
	}
	if _, err := d.action(g, "bob", "", shareRequest{Action: "accept", Code: token}, now); err != nil {
		t.Fatal(err)
	}
	if _, err := d.action(g, "carol", "", shareRequest{Action: "accept", Code: token}, now); err == nil {
		t.Fatal("bearer invitation reused")
	}
	_, err = d.action(g, "alice", "carol", shareRequest{Action: "invite", Tag: tag}, now)
	if err != nil {
		t.Fatal(err)
	}
	for id, i := range d.Invitations {
		if i.Recipient == "carol" {
			if _, err = d.action(g, "bob", "", shareRequest{Action: "preview", Invitation: id}, now); err == nil {
				t.Fatal("targeted invitation leaked")
			}
		}
	}
}

func TestSharedRecurrenceAndConcurrentEdits(t *testing.T) {
	d, _ := (&sharingService{path: t.TempDir() + "/sharing.json"}).load()
	a, b := newTestReplica("a"), newTestReplica("b")
	left, right := core.RandomID(), core.RandomID()
	d.Tags["group"] = &sharedTag{"Errands", "tag", "#000000", map[string]memberTag{"a": {left, true}, "b": {right, true}}}
	task := core.RandomID()
	a.edit(left, "tag", "name", "Errands")
	a.edit(task, "task", "title", "Water plants")
	a.edit(task, "task", "tags", `["`+left+`"]`)
	settle := func() {
		t.Helper()
		for range 2 {
			d.ingest("a", a.view())
			d.ingest("b", b.view())
			for p, r := range map[string]*testReplica{"a": a, "b": b} {
				d.project(p, r.view())
				if len(d.Pending[p]) > 0 {
					if err := deliver(&gateway{engine: r}, d.Pending[p]); err != nil {
						t.Fatal(err)
					}
					delete(d.Pending, p)
				}
			}
		}
	}
	settle()
	_, parent := d.copyOf("a", task)
	for p, r := range map[string]*testReplica{"a": a, "b": b} {
		id := parent.Copies[p].Local
		r.edit(id, "task", "title", "Edited by "+p)
		r.edit(id, "task", "completed", "true")
		child := occurrenceID(id, "2026-12-05")
		r.edit(child, "task", "title", "Next occurrence")
		r.edit(child, "task", "parentId", id)
		r.edit(child, "task", "dueDate", "2026-12-05")
		r.edit(child, "task", "tags", r.view()[id].Value("tags"))
	}
	settle()
	if len(d.Tasks) != 2 {
		t.Fatalf("expected one recurring successor, got %d shared tasks", len(d.Tasks))
	}
	for p, r := range map[string]*testReplica{"a": a, "b": b} {
		id := parent.Copies[p].Local
		if !r.view()[id].Conflict("title") {
			t.Fatal("concurrent edit lost")
		}
		child := r.view()[occurrenceID(id, "2026-12-05")]
		if child.Value("parentId") != id || child.Value("title") != "Next occurrence" {
			t.Fatal("wrong recurring projection")
		}
	}
	b.edit(parent.Copies["b"].Local, "task", "title", "Resolved")
	settle()
	if a.view()[task].Conflict("title") || a.view()[task].Value("title") != "Resolved" {
		t.Fatal("resolution did not converge")
	}
}
