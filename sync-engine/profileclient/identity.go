// Package profileclient scopes account resolution to Tasks.
package profileclient

import (
	"context"
	shared "github.com/CamilleHbp/sync-core/profileclient"
)

var ErrRateLimited = shared.ErrRateLimited

func Endpoint(path string) (string, error) { return shared.Endpoint(path) }
func Resolve(ctx context.Context, code string) (string, error) {
	return shared.Resolve(ctx, "tasks", code)
}
