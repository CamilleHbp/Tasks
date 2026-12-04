package mobile

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"path/filepath"
	"time"

	"github.com/CamilleHbp/Tasks/sync-engine/tasks"
)

// Use the same authenticated HTTPS workspace as sync. Read just the transport
// fields from the existing replica, including its workspace routing prefix.
func (c *Client) workspaceRequest(ctx context.Context, method, payload string) string {
	db, err := sql.Open("sqlite", filepath.Join(c.directory, "sync.sqlite"))
	if err != nil {
		return `{"error":"storage_unavailable"}`
	}
	defer db.Close()
	var origin, token string
	err = db.QueryRowContext(ctx, "SELECT json_extract(value,'$.origin'),json_extract(value,'$.token') FROM meta WHERE key='identity'").Scan(&origin, &token)
	if err != nil || token == "" {
		return `{"error":"sign_in_required"}`
	}
	addr, err := url.Parse(origin)
	if err != nil || addr.User != nil || addr.Host == "" || (addr.Scheme != "https" && !(addr.Scheme == "http" && (addr.Hostname() == "localhost" || net.ParseIP(addr.Hostname()).IsLoopback()))) {
		return `{"error":"invalid_origin"}`
	}
	req, err := http.NewRequestWithContext(ctx, "POST", origin+"/api/v1/"+method, bytes.NewBufferString(payload))
	if err != nil {
		return `{"error":"invalid_origin"}`
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("X-Sync-Namespace", tasks.Namespace)
	client := http.Client{Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		return `{"error":"profile_unavailable"}`
	}
	defer res.Body.Close()
	limit := int64(65536)
	if method == "image" {
		limit = 125000
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, limit))
	if err != nil || !json.Valid(data) {
		return `{"error":"profile_unavailable"}`
	}
	if res.StatusCode != 200 {
		var p struct{ Code, Error string }
		_ = json.Unmarshal(data, &p)
		if p.Code == "" {
			p.Code = p.Error
		}
		if p.Code == "" {
			p.Code = "profile_unavailable"
		}
		data, _ = json.Marshal(map[string]string{"error": p.Code})
	}
	return string(data)
}
