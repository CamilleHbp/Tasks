package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"golang.org/x/image/webp"
)

var imageDigest = regexp.MustCompile("^[0-9a-f]{64}$")

// Called only after session authentication. Each workspace owns its own immutable objects.
func (s *server) image(w http.ResponseWriter, r *http.Request, workspace string) {
	var input struct {
		Action string
		Hash   string
		Data   []byte
	}
	r.Body = http.MaxBytesReader(w, r.Body, 125000)
	if json.NewDecoder(r.Body).Decode(&input) != nil || !imageDigest.MatchString(input.Hash) {
		problem(w, 400, "invalid_image")
		return
	}
	method := http.MethodGet
	if input.Action == "put" {
		method = http.MethodPut
		cfg, err := webp.DecodeConfig(bytes.NewReader(input.Data))
		if err != nil || cfg.Width > 1600 || cfg.Height > 1600 || len(input.Data) > 90000 ||
			fmt.Sprintf("%x", sha256.Sum256(input.Data)) != input.Hash {
			problem(w, 400, "invalid_image")
			return
		}
	} else if input.Action != "get" || len(input.Data) != 0 {
		problem(w, 400, "invalid_image")
		return
	}
	endpoint := os.Getenv("TASK_IMAGES_BUCKET_URL")
	region := os.Getenv("TASK_IMAGES_REGION")
	creds := aws.Credentials{AccessKeyID: os.Getenv("TASK_IMAGES_ACCESS_KEY"), SecretAccessKey: os.Getenv("TASK_IMAGES_SECRET_KEY")}
	if endpoint == "" || region == "" || !creds.HasKeys() {
		problem(w, 503, "image_storage_unavailable")
		return
	}
	key := fmt.Sprintf("/tasks/%x/%s.webp", sha256.Sum256([]byte(workspace)), input.Hash)
	req, err := http.NewRequestWithContext(r.Context(), method, endpoint+key, bytes.NewReader(input.Data))
	if err != nil {
		problem(w, 503, "image_storage_unavailable")
		return
	}
	payloadHash := sha256.Sum256(input.Data)
	hash := hex.EncodeToString(payloadHash[:])
	req.Header.Set("X-Amz-Content-Sha256", hash)
	if method == http.MethodPut {
		req.Header.Set("Content-Type", "image/webp")
	}
	err = v4.NewSigner().SignHTTP(r.Context(), creds, req, hash, "s3", region, time.Now())
	if err != nil {
		problem(w, 503, "image_storage_unavailable")
		return
	}
	client := http.Client{Timeout: 12 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		problem(w, 503, "image_storage_unavailable")
		return
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		problem(w, 503, "image_storage_unavailable")
		return
	}
	if method == http.MethodPut {
		reply(w, 200, map[string]bool{"ok": true})
		return
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, 90001))
	if err != nil || len(data) > 90000 || fmt.Sprintf("%x", sha256.Sum256(data)) != input.Hash {
		problem(w, 503, "image_storage_unavailable")
		return
	}
	reply(w, 200, map[string][]byte{"data": data})
}
