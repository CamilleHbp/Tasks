package mobile

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"

	core "github.com/CamilleHbp/sync-core"
)

func imageHash(data []byte) string { return fmt.Sprintf("%x", sha256.Sum256(data)) }

func (c *Client) imageRequest(ctx context.Context, action, hash string, data []byte) ([]byte, error) {
	body, err := json.Marshal(struct {
		Action string `json:"action"`
		Hash   string `json:"hash"`
		Data   []byte `json:"data,omitempty"`
	}{action, hash, data})
	if err != nil {
		return nil, err
	}
	var result struct {
		OK    bool
		Error string
		Data  []byte
	}
	if json.Unmarshal([]byte(c.workspaceRequest(ctx, "image", string(body))), &result) != nil || result.Error != "" {
		return nil, errors.New("image storage unavailable")
	}
	if action == "put" && !result.OK || action == "get" && imageHash(result.Data) != hash {
		return nil, errors.New("invalid image response")
	}
	return result.Data, nil
}

// Upload first, then commit the content hash. A failed transfer leaves the client's
// durable edit queued. Repeating the PUT writes the same immutable bytes.
func (c *Client) uploadImages(ctx context.Context, ops []core.Operation) error {
	for i, op := range ops {
		if !strings.HasPrefix(op.Field, "image-") || op.Value == "" {
			continue
		}
		step, encoded, ok := strings.Cut(op.Value, "\n")
		if !ok || len(encoded) > 120000 {
			return errors.New("invalid image")
		}
		data, err := base64.StdEncoding.DecodeString(encoded)
		if err != nil {
			return err
		}
		hash := imageHash(data)
		if _, err = c.imageRequest(ctx, "put", hash, data); err != nil {
			return err
		}
		ops[i].Value = step + "\n" + hash
	}
	return nil
}

// The signed log contains only references. A private content-addressed cache
// serves repeat reads offline and the outer app keeps its normal portable backup.
func (c *Client) loadImages(ctx context.Context, view *core.ClientView) error {
	view.Records = slices.Clone(view.Records)
	for i, record := range view.Records {
		view.Records[i].Fields = maps.Clone(record.Fields)
		for field, versions := range record.Fields {
			if !strings.HasPrefix(field, "image-") {
				continue
			}
			hydrated := slices.Clone(versions)
			for j, version := range versions {
				if version.Value == "" {
					continue
				}
				step, hash, ok := strings.Cut(version.Value, "\n")
				if _, err := hex.DecodeString(hash); !ok || len(hash) != 64 || err != nil {
					return errors.New("invalid image reference")
				}
				dir := filepath.Join(c.directory, "task-images", imageHash([]byte(view.Workspace)))
				path := filepath.Join(dir, hash)
				data, err := os.ReadFile(path)
				if err != nil || imageHash(data) != hash {
					data, err = c.imageRequest(ctx, "get", hash, nil)
					if err != nil {
						return err
					}
					if err = os.MkdirAll(dir, 0700); err != nil {
						return err
					}
					if err = os.WriteFile(path, data, 0600); err != nil {
						return err
					}
				}
				hydrated[j].Value = step + "\n" + base64.StdEncoding.EncodeToString(data)
			}
			view.Records[i].Fields[field] = hydrated
		}
	}
	return nil
}
