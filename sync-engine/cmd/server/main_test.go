package main

import (
	"context"
	"encoding/json"
	"github.com/CamilleHbp/Tasks/sync-engine/tasks"
	core "github.com/CamilleHbp/sync-core"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDevicesOfflineConflictAndRestart(t *testing.T) {
	directory := t.TempDir()
	server, err := newServer(directory)
	if err != nil {
		t.Fatal(err)
	}
	defer server.db.Close()
	endpoint := httptest.NewServer(server)
	defer endpoint.Close()
	var code string
	raw, _ := os.ReadFile(filepath.Join(directory, "access-code.json"))
	if err := json.Unmarshal(raw, &code); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	devices := make([]*core.Client, 2)
	for i := range devices {
		devices[i], err = core.NewClient(t.TempDir(), tasks.Config())
		if err != nil {
			t.Fatal(err)
		}
		defer devices[i].Close()
		if err = devices[i].Connect(ctx, endpoint.URL, code); err != nil {
			t.Fatal(err)
		}
	}
	title := core.Operation{ID: core.RandomID(), Record: core.RandomID(), Kind: "task", Field: "title", Value: "A personal task"}
	due := core.Operation{ID: core.RandomID(), Record: title.Record, Kind: "task", Field: "dueDate", Value: "2026-10-16"}
	rolled := core.Operation{ID: core.RandomID(), Record: title.Record, Kind: "task", Field: "rolledTo", Value: due.Value}
	if err = devices[0].Apply([]core.Operation{title, due, rolled}); err != nil {
		t.Fatal(err)
	}
	for _, c := range devices {
		if err = c.Sync(ctx); err != nil {
			t.Fatal(err)
		}
	}
	checkpoint, supported, err := devices[0].Checkpoint(ctx)
	if err != nil || !supported {
		t.Fatal("checkpoint unavailable", err)
	}
	current, err := devices[0].View()
	if err != nil || checkpoint.Digest != core.RecordsDigest(current.Records) {
		t.Fatal("durable checkpoint differs", err)
	}
	remote, err := devices[1].View()
	if err != nil || len(remote.Records) != 1 || remote.Records[0].Value("rolledTo") != due.Value {
		t.Fatal("second device did not receive rollover", err)
	}
	reschedule := core.Operation{ID: core.RandomID(), Record: title.Record, Kind: "task", Field: "dueDate", Value: "2026-10-17", Replaces: []string{due.ID}}
	clear := core.Operation{ID: core.RandomID(), Record: title.Record, Kind: "task", Field: "rolledTo", Value: "", Replaces: []string{rolled.ID}}
	if err = devices[1].Apply([]core.Operation{reschedule, clear}); err != nil {
		t.Fatal(err)
	}
	editA := core.Operation{ID: core.RandomID(), Record: title.Record, Kind: "task", Field: "title", Value: "Android edit", Replaces: []string{title.ID}}
	editB := editA
	editB.ID = core.RandomID()
	editB.Value = "Desktop edit"
	for i, edit := range []core.Operation{editA, editB} {
		if err = devices[i].Apply([]core.Operation{edit}); err != nil {
			t.Fatal(err)
		}
	}
	for _, i := range []int{0, 1, 0} {
		if err = devices[i].Sync(ctx); err != nil {
			t.Fatal(err)
		}
	}
	for _, c := range devices {
		view, err := c.View()
		if err != nil {
			t.Fatal(err)
		}
		if view.Pending != 0 || len(view.Records) != 1 || len(view.Records[0].Fields["title"]) != 2 {
			t.Fatalf("conflicting offline edits were lost: %+v", view)
		}
		if view.Records[0].Value("dueDate") != reschedule.Value || view.Records[0].Value("rolledTo") != "" {
			t.Fatal("rescheduling did not clear the rollover on both devices")
		}
	}
	server.db.Close()
	reopened, err := newServer(directory)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.db.Close()
	if reopened.account.CodeHash != digest(code) {
		t.Fatal("access code changed on restart")
	}
}

func TestWrongCodeCannotResetClient(t *testing.T) {
	server, err := newServer(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer server.db.Close()
	endpoint := httptest.NewServer(server)
	defer endpoint.Close()
	client, err := core.NewClient(t.TempDir(), tasks.Config())
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()
	if err = client.Connect(context.Background(), endpoint.URL, "incorrect"); err == nil {
		t.Fatal("accepted wrong code")
	}
}

func TestSharedKeyAuthenticatesOnlyLinkedWorkspace(t *testing.T) {
	one, err := newServer(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer one.db.Close()
	twoDir := t.TempDir()
	two, err := newServer(twoDir)
	if err != nil {
		t.Fatal(err)
	}
	defer two.db.Close()
	code := core.RandomID()
	resolver := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var in struct{ App, Code string }
		if r.URL.Path != "/api/v2/sync/identity" || json.NewDecoder(r.Body).Decode(&in) != nil || in.App != "tasks" || in.Code != code {
			problem(w, 401, "invalid_code")
			return
		}
		reply(w, 200, map[string]string{"account": two.e.Keys.SignKey.GetPublic().Account()})
	}))
	defer resolver.Close()
	t.Setenv("SYNC_PROFILE_ORIGIN", resolver.URL)
	raw, err := os.ReadFile(filepath.Join(twoDir, "access-code.json"))
	if err != nil {
		t.Fatal(err)
	}
	var obsolete string
	if err = json.Unmarshal(raw, &obsolete); err != nil {
		t.Fatal(err)
	}
	login := httptest.NewRequest("POST", "/api/v1/login", strings.NewReader(`{"code":"`+obsolete+`"}`))
	login.Header.Set("X-Sync-Namespace", tasks.Namespace)
	login.Header.Set("Content-Type", "application/json")
	got := httptest.NewRecorder()
	two.ServeHTTP(got, login)
	if got.Code != 401 {
		t.Fatal("second access code accepted by a linked workspace")
	}

	for _, tc := range []struct {
		s    *server
		want int
	}{{one, 401}, {two, 200}} {
		body, _ := json.Marshal(map[string]string{"code": code})
		req := httptest.NewRequest("POST", "/api/v1/login", strings.NewReader(string(body)))
		req.Header.Set("X-Sync-Namespace", tasks.Namespace)
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		tc.s.ServeHTTP(w, req)
		if w.Code != tc.want {
			t.Fatalf("status %d, want %d", w.Code, tc.want)
		}
	}
}
