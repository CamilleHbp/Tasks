package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestNativeAddressKeepsWorkspacesSeparate(t *testing.T) {
	makeBackend := func(code string) *httptest.Server {
		return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/api/v1/login" {
				var in struct{ Code string }
				_ = json.NewDecoder(r.Body).Decode(&in)
				if in.Code != code && !(in.Code == strings.Repeat("s", 48) && code == "two") {
					t.Error("code sent to wrong workspace")
					fail(w, 401)
					return
				}
				send(w, 200, map[string]string{"token": "private-" + code})
				return
			}
			if r.Header.Get("Authorization") != "Bearer private-"+code {
				fail(w, 401)
				return
			}
			send(w, 200, map[string]string{"server": code})
		}))
	}
	a, b := makeBackend("one"), makeBackend("two")
	defer a.Close()
	defer b.Close()
	first, second := setup(t), setup(t)
	first.upstream = a.URL
	second.upstream = b.URL
	shared := strings.Repeat("s", 48)
	resolver := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var in struct{ App, Code string }
		if json.NewDecoder(r.Body).Decode(&in) != nil || in.App != "tasks" || in.Code != shared {
			fail(w, 401)
			return
		}
		send(w, 200, map[string]string{"account": "second-public"})
	}))
	defer resolver.Close()
	t.Setenv("SYNC_PROFILE_ORIGIN", resolver.URL)
	ws := workspaces{byAccount: map[string]*gateway{"second-public": second}, primary: first, byOrigin: map[string]*gateway{b.URL: second}, byCode: map[string]*gateway{hash("one"): first, hash("two"): second}}
	call := func(route, body, token string) (int, map[string]string) {
		r := httptest.NewRequest("POST", "/api/v1/"+route, strings.NewReader(body))
		r.Header.Set("X-Sync-Namespace", "studio.camille.vervetwodo.task.v1")
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		ws.ServeHTTP(w, r)
		var out map[string]string
		_ = json.Unmarshal(w.Body.Bytes(), &out)
		return w.Code, out
	}
	linked := ws.byAccount
	ws.byAccount = nil // Standalone servers retain their local sign-in.
	for _, code := range []string{"one", "two"} {
		status, out := call("login", `{"code":"`+code+`"}`, "")
		if status != 200 {
			t.Fatal(status)
		}
		token := out["token"]
		status, out = call("checkpoint", "{}", token)
		if status != 200 || out["server"] != code {
			t.Fatal("wrong workspace")
		}
	}
	ws.byAccount = linked
	if status, _ := call("login", `{"code":"two"}`, ""); status != 401 {
		t.Fatal("hosted workspace accepted a second access code")
	}
	status, session := call("login", `{"code":"`+shared+`"}`, "")
	if status != 200 {
		t.Fatal("shared key rejected", status)
	}
	status, result := call("checkpoint", "{}", session["token"])
	if status != 200 || result["server"] != "two" {
		t.Fatal("shared key reached wrong workspace")
	}
	if status, _ := call("checkpoint", "{}", hash(a.URL)+".private-two"); status != 401 {
		t.Fatal("cross-workspace session accepted")
	}
	if status, _ := call("login", `{"code":"wrong"}`, ""); status != 401 {
		t.Fatal("unknown code accepted")
	}
}
