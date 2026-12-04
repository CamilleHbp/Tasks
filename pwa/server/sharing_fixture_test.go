package main

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"testing"
)

// Optional loopback-only browser and Android instrumentation fixture. Each
// upstream is a real Tasks server with its own temporary database.
func TestServeSharingFixture(t *testing.T) {
	dir := os.Getenv("TASKS_SHARING_FIXTURE")
	if dir == "" {
		t.Skip("requires isolated workspace servers")
	}
	var entries []struct{ Origin, Account string }
	raw, err := os.ReadFile(filepath.Join(dir, "accounts.json"))
	if err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(raw, &entries); err != nil || len(entries) != 4 {
		t.Fatal("invalid fixture")
	}
	ws := workspaces{byOrigin: map[string]*gateway{}, byAccount: map[string]*gateway{}}
	for i, entry := range entries {
		g := openGateway(filepath.Join(dir, "gateway", hash(entry.Origin)), entry.Origin, "test_"+hash(entry.Origin)[:12])
		if i == 0 {
			ws.primary = g
		} else {
			ws.byOrigin[entry.Origin] = g
		}
		ws.byAccount[entry.Account] = g
	}
	startSharing(ws, filepath.Join(dir, "gateway"))
	t.Fatal(http.ListenAndServe("127.0.0.1:18849", ws))
}
