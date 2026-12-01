package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	core "github.com/CamilleHbp/sync-core"
)

// Sign only a validated profile action. The signature is audience-bound and the
// profile service consumes its nonce, so neither grocery nor task credentials
// need to leave their own authentication server.
func (s *server) profile(w http.ResponseWriter, r *http.Request) {
	var in struct{ Action, Name, Handle, Code string }
	if decode(w, r, &in) != nil {
		problem(w, 400, "invalid_request")
		return
	}
	switch in.Action {
	case "get", "edit", "claim", "preview", "pair", "groceries":
	default:
		problem(w, 400, "invalid_request")
		return
	}
	issuer := s.e.Keys.SignKey
	proof, err := json.Marshal(map[string]any{
		"audience": "studio.camille.sync.profile.v1", "account": issuer.GetPublic().Account(), "nonce": core.RandomID(),
		"expires": time.Now().Add(time.Minute).Unix(), "action": in.Action, "name": in.Name, "handle": in.Handle, "code": in.Code,
	})
	if err != nil {
		problem(w, 500, "sync_failed")
		return
	}
	signature, err := issuer.Sign(proof)
	if err != nil {
		problem(w, 500, "sync_failed")
		return
	}
	body, err := json.Marshal(map[string][]byte{"assertion": proof, "signature": signature})
	if err != nil {
		problem(w, 500, "sync_failed")
		return
	}
	origin := strings.TrimRight(os.Getenv("SYNC_PROFILE_ORIGIN"), "/")
	endpoint, err := url.Parse(origin)
	if err != nil || endpoint.User != nil || endpoint.Host == "" || endpoint.Path != "" || endpoint.RawQuery != "" || endpoint.Fragment != "" || (endpoint.Scheme != "https" && !(endpoint.Scheme == "http" && (endpoint.Hostname() == "localhost" || net.ParseIP(endpoint.Hostname()).IsLoopback()))) {
		problem(w, 503, "profile_unavailable")
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), "POST", origin+"/api/v2/tasks/profile", bytes.NewReader(body))
	if err != nil {
		problem(w, 503, "profile_unavailable")
		return
	}
	req.Header.Set("Content-Type", "application/json")
	client := http.Client{Timeout: 12 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	s.mu.Unlock()
	defer s.mu.Lock()
	res, err := client.Do(req)
	if err != nil {
		problem(w, 503, "profile_unavailable")
		return
	}
	defer res.Body.Close()
	var out json.RawMessage
	if json.NewDecoder(io.LimitReader(res.Body, 65536)).Decode(&out) != nil {
		problem(w, 503, "profile_unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	reply(w, res.StatusCode, out)
}
