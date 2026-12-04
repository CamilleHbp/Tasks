package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// Route only to a configured workspace. Each backend still authenticates its
// own bearer token. The prefix survives gateway restarts without a token store.
func (ws workspaces) native(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Header.Get("X-Sync-Namespace") != "studio.camille.vervetwodo.task.v1" {
		fail(w, 403)
		return
	}
	route := strings.TrimPrefix(r.URL.Path, "/api/v1/")
	login := route == "login"
	switch route {
	case "image", "sharing", "profile", "login", "logout", "checkpoint", "sync", "native":
		if r.Method != http.MethodPost || !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			fail(w, 405)
			return
		}
	case "events":
		if r.Method != http.MethodGet {
			fail(w, 405)
			return
		}
	default:
		fail(w, 404)
		return
	}
	g := ws.primary
	token := ""
	var loginCode string
	if login {
		var input struct {
			Code string `json:"code"`
		}
		if decode(w, r, &input) != nil || len(input.Code) > 200 {
			fail(w, 400)
			return
		}
		if len(ws.byCode) > 0 || len(ws.byAccount) > 0 {
			var status int
			g, status = ws.loginWorkspace(r, input.Code)
			if status != 200 {
				if status == 401 {
					send(w, 401, map[string]string{"code": "invalid_code"})
				} else {
					fail(w, status)
				}
				return
			}

		}
		loginCode = input.Code
		b, _ := json.Marshal(input)
		r.Body = io.NopCloser(bytes.NewReader(b))
		r.ContentLength = int64(len(b))
	} else {
		bearer, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		shard, raw, found := strings.Cut(bearer, ".")
		if !ok || !found || raw == "" {
			fail(w, 401)
			return
		}
		if shard != hash(g.upstream) {
			g = nil
			for _, candidate := range ws.byOrigin {
				if hash(candidate.upstream) == shard {
					g = candidate
					break
				}
			}
			if g == nil {
				fail(w, 401)
				return
			}
		}
		token = raw
		r.Body = http.MaxBytesReader(w, r.Body, 4<<20)
	}
	if route == "sharing" {
		if g.sharing == nil {
			fail(w, 404)
			return
		}
		req, err := http.NewRequestWithContext(r.Context(), "POST", g.upstream+"/api/v1/profile", strings.NewReader(`{"action":"get"}`))
		if err != nil {
			fail(w, 503)
			return
		}
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("X-Sync-Namespace", "studio.camille.vervetwodo.task.v1")
		req.Header.Set("Content-Type", "application/json")
		client := http.Client{Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		resp, err := client.Do(req)
		if err != nil {
			fail(w, 503)
			return
		}
		defer resp.Body.Close()
		if resp.StatusCode != 200 {
			fail(w, resp.StatusCode)
			return
		}
		var profile sharingProfile
		if json.NewDecoder(io.LimitReader(resp.Body, 65536)).Decode(&profile) != nil || profile.ID == "" {
			fail(w, 403)
			return
		}
		g.sharing.serve(g, profile, w, r)
		return
	}
	target, err := url.Parse(g.upstream)
	if err != nil {
		fail(w, 503)
		return
	}
	proxy := httputil.ReverseProxy{Rewrite: func(p *httputil.ProxyRequest) {
		p.SetURL(target)
		p.Out.Host = target.Host
		p.Out.Header = make(http.Header)
		p.Out.Header.Set("Content-Type", "application/json")
		p.Out.Header.Set("X-Sync-Namespace", "studio.camille.vervetwodo.task.v1")
		if token != "" {
			p.Out.Header.Set("Authorization", "Bearer "+token)
		}
		p.Out.URL.RawQuery = ""
	}}
	if login {
		proxy.ModifyResponse = func(resp *http.Response) error {
			if resp.StatusCode != 200 {
				return nil
			}
			defer resp.Body.Close()
			var result map[string]json.RawMessage
			if err := json.NewDecoder(io.LimitReader(resp.Body, 8<<20)).Decode(&result); err != nil {
				return err
			}
			var raw string
			if err := json.Unmarshal(result["token"], &raw); err != nil {
				return err
			}
			if raw == "" {
				return io.ErrUnexpectedEOF
			}
			if g.sharing != nil {
				// A native-only account also needs a gateway replica for cross-account delivery.
				go func() {
					if _, err := g.shareProfile(); err != nil {
						var result struct{}
						if g.replica("connect", map[string]string{"origin": g.upstream, "code": loginCode}, &result) == nil {
							g.sharing.changed()
						}
					}
				}()
			}
			result["token"], _ = json.Marshal(hash(g.upstream) + "." + raw)
			b, err := json.Marshal(result)
			if err != nil {
				return err
			}
			resp.Body = io.NopCloser(bytes.NewReader(b))
			resp.ContentLength = int64(len(b))
			resp.Header.Set("Content-Length", strconv.Itoa(len(b)))
			return nil
		}
	}
	proxy.ServeHTTP(w, r)
}
