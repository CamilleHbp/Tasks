// The gateway coordinates sharing between otherwise independent private replicas.
// Only explicit membership changes create grants. Task records carry no grants.
package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/CamilleHbp/Tasks/sync-engine/mobile"
	core "github.com/CamilleHbp/sync-core"
)

type sharingProfile struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Handle string `json:"handle"`
}
type memberTag struct {
	Local  string
	Active bool
}
type sharedTag struct {
	Name, Icon, Color string
	Members           map[string]memberTag
}
type tagInvitation struct {
	Tag, Inviter, Recipient, SecretHash, Accepted string
	Expires                                       int64
}
type sharingState struct {
	Retired     map[string]map[string]string // private record ID to kind, scoped to the former member
	Profiles    map[string]sharingProfile
	Tags        map[string]*sharedTag
	Invitations map[string]*tagInvitation
	Tasks       map[string]*sharedTask
	Pending     map[string][]core.Operation
}
type sharingService struct {
	mu       sync.Mutex
	path     string
	gateways []*gateway
	wake     chan struct{}
}
type shareRequest struct{ Action, Tag, Task, Handle, RecipientID, Invitation, Code string }
type shareProblem struct {
	status int
	code   string
}

func (e shareProblem) Error() string { return e.code }

var shareMissing = shareProblem{404, "sharingUnavailable"}

func (s *sharingService) load() (*sharingState, error) {
	var d sharingState
	raw, err := os.ReadFile(s.path)
	if errors.Is(err, os.ErrNotExist) {
		return &sharingState{Retired: map[string]map[string]string{}, Profiles: map[string]sharingProfile{}, Tags: map[string]*sharedTag{}, Invitations: map[string]*tagInvitation{}, Tasks: map[string]*sharedTask{}, Pending: map[string][]core.Operation{}}, nil
	}
	if err != nil {
		return nil, err
	}
	err = json.Unmarshal(raw, &d)
	return &d, err
}
func (g *gateway) replica(method string, payload any, out any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	g.call.Lock()
	raw := g.engine.Call(method, string(body))
	g.call.Unlock()
	var problem struct{ Error string }
	if json.Unmarshal([]byte(raw), &problem) != nil || problem.Error != "" {
		return errors.New("replica unavailable")
	}
	return json.Unmarshal([]byte(raw), out)
}
func (g *gateway) shareProfile() (sharingProfile, error) {
	var p sharingProfile
	err := g.replica("profile", map[string]string{"action": "get"}, &p)
	if err == nil && (p.ID == "" || p.Handle == "") {
		err = errors.New("profile unavailable")
	}
	return p, err
}
func (d *sharingState) memberTag(profile, local string) (string, *sharedTag) {
	for id, t := range d.Tags {
		if m := t.Members[profile]; m.Active && m.Local == local {
			return id, t
		}
	}
	return "", nil
}
func (s *sharingService) changed() {
	select {
	case s.wake <- struct{}{}:
	default:
	}
}
func (s *sharingService) serve(g *gateway, p sharingProfile, w http.ResponseWriter, r *http.Request) {
	var in shareRequest
	if decode(w, r, &in) != nil {
		fail(w, 400)
		return
	}
	var target sharingProfile
	if in.Action == "search" || (in.Action == "invite" && in.Handle != "") {
		handle := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(in.Handle)), "@")
		var matches struct {
			People []struct {
				sharingProfile
				Known bool `json:"known"`
			} `json:"people"`
		}
		if err := g.replica("profile", map[string]string{"action": "search", "handle": handle}, &matches); err != nil || matches.People == nil {
			fail(w, 503)
			return
		}
		if in.Action == "search" {
			s.mu.Lock()
			state, err := s.load()
			s.mu.Unlock()
			if err != nil {
				fail(w, 503)
				return
			}
			for i, person := range matches.People {
				for _, invite := range state.Invitations {
					if invite.Inviter == p.ID && (invite.Recipient == person.ID || invite.Accepted == person.ID) {
						matches.People[i].Known = true
						break
					}
				}
			}
			send(w, 200, matches)
			return
		}
		for _, person := range matches.People {
			if person.Handle != handle {
				continue
			}
			if target.ID != "" && target.ID != person.ID {
				fail(w, 503)
				return
			}
			target = person.sharingProfile
		}
		if target.ID == "" || (in.RecipientID != "" && target.ID != in.RecipientID) {
			send(w, 404, map[string]string{"error": "handleUnknown"})
			return
		}
	}
	// Native devices sync directly to their workspace. Pull their saved tag into
	// this replica before the invitation resolves its ID, including the first share.
	if in.Action == "invite" {
		var checked struct{ State struct{ Authenticated bool } }
		if err := g.replica("sync", struct{}{}, &checked); err != nil || !checked.State.Authenticated {
			fail(w, http.StatusServiceUnavailable)
			return
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	d, err := s.load()
	var result any
	if err == nil {
		d.Profiles[p.ID] = p
		if target.ID != "" {
			d.Profiles[target.ID] = target
		}
		if in.Action == "remove" || in.Action == "leave" || in.Action == "add" {
			if len(d.Pending[p.ID]) > 0 {
				err = deliver(g, d.Pending[p.ID])
				if err == nil {
					delete(d.Pending, p.ID)
				}
			}
			if err == nil {
				var records map[string]core.Record
				records, err = g.shareRecords()
				if err == nil {
					d.ingest(p.ID, records)
				}
			}
		}
		if err == nil {
			result, err = d.action(g, p.ID, target.ID, in, time.Now())
		}
	}
	if err == nil && in.Action != "list" && in.Action != "preview" {
		d.freezeDepartures()
		err = core.AtomicJSON(s.path, d)
		if err == nil {
			s.changed()
		}
	}
	if err != nil {
		var problem shareProblem
		if errors.As(err, &problem) {
			send(w, problem.status, map[string]string{"error": problem.code})
		} else {
			fail(w, 503)
		}
		return
	}
	send(w, 200, result)
}
func (d *sharingState) inviteView(id string, i *tagInvitation) map[string]any {
	return map[string]any{"id": id, "name": d.Tags[i.Tag].Name, "inviter": d.Profiles[i.Inviter]}
}
func (d *sharingState) action(g *gateway, profile, target string, in shareRequest, now time.Time) (any, error) {
	id, t := d.memberTag(profile, in.Tag)
	ok := map[string]bool{"ok": true}
	switch in.Action {
	case "list":
		tags := map[string]any{}
		invites := []any{}
		for _, t := range d.Tags {
			m := t.Members[profile]
			if !m.Active {
				continue
			}
			members := []sharingProfile{}
			for p, m := range t.Members {
				if m.Active {
					members = append(members, d.Profiles[p])
				}
			}
			slices.SortFunc(members, func(a, b sharingProfile) int { return strings.Compare(a.Handle, b.Handle) })
			tags[m.Local] = map[string]any{"name": t.Name, "members": members}
		}
		for id, i := range d.Invitations {
			if i.Recipient == profile && i.Accepted == "" && i.Expires > now.Unix() && d.Tags[i.Tag].Members[i.Inviter].Active && !d.Tags[i.Tag].Members[profile].Active {
				invites = append(invites, d.inviteView(id, i))
			}
		}
		return map[string]any{"tags": tags, "invitations": invites}, nil
	case "invite":
		if target == profile {
			return nil, shareProblem{409, "alreadyMember"}
		}
		if t == nil {
			records, err := g.shareRecords()
			if err != nil {
				return nil, err
			}
			r, ok := records[in.Tag]
			if !ok || r.Kind != "tag" || r.Value("deleted") == "true" {
				return nil, shareMissing
			}
			id = core.RandomID()
			t = &sharedTag{r.Value("name"), r.Value("icon"), r.Value("color"), map[string]memberTag{profile: {in.Tag, true}}}
			if t.Color == "" {
				t.Color = "#3877B8"
			}
			if t.Icon == "" {
				t.Icon = "tag"
			}
			d.Tags[id] = t
		}
		if t.Members[target].Active {
			return nil, shareProblem{409, "alreadyMember"}
		}
		if target != "" {
			for _, prior := range d.Invitations {
				if prior.Tag == id && prior.Inviter == profile && prior.Recipient == target && prior.Accepted == "" && prior.Expires > now.Unix() {
					return ok, nil
				}
			}
		}
		invite := &tagInvitation{Tag: id, Inviter: profile, Recipient: target, Expires: now.Add(7 * 24 * time.Hour).Unix()}
		key := core.RandomID()
		d.Invitations[key] = invite
		if target != "" {
			return ok, nil
		}
		secret := core.RandomID()
		invite.SecretHash = hash(secret)
		return map[string]string{"code": key + "." + secret}, nil
	case "preview", "accept":
		key := in.Invitation
		secret := ""
		if in.Code != "" {
			var found bool
			key, secret, found = strings.Cut(in.Code, ".")
			if !found || secret == "" {
				return nil, shareMissing
			}
		}
		i := d.Invitations[key]
		if i == nil || (i.Recipient != "" && i.Recipient != profile) || (i.Recipient == "" && i.SecretHash != hash(secret)) {
			return nil, shareMissing
		}
		t = d.Tags[i.Tag]
		if i.Accepted != "" {
			if in.Action == "accept" && i.Accepted == profile && t.Members[profile].Active {
				return ok, nil
			}
			return nil, shareMissing
		}
		if i.Expires <= now.Unix() || !t.Members[i.Inviter].Active {
			return nil, shareMissing
		}
		if t.Members[profile].Active {
			return nil, shareProblem{409, "alreadyMember"}
		}
		if in.Action == "preview" {
			return d.inviteView(key, i), nil
		}
		t.Members[profile] = memberTag{core.RandomID(), true}
		i.Accepted = profile
		return ok, nil
	case "leave":
		if t == nil {
			return ok, nil
		}
		m := t.Members[profile]
		d.retire(profile, m.Local, "tag")
		m.Active = false
		t.Members[profile] = m
		// Invalidate outstanding invitations from this membership, including after rejoining.
		for _, i := range d.Invitations {
			if i.Tag == id && i.Inviter == profile && i.Accepted == "" {
				i.Expires = 0
			}
		}
		return ok, nil
	case "remove", "add":
		if t == nil {
			return nil, shareMissing
		}
		for _, task := range d.Tasks {
			m := task.Copies[profile]
			if m == nil || m.Local != in.Task || !m.Active || m.Final != nil || !task.visible(d, profile) {
				continue
			}
			if in.Action == "remove" {
				if task.Links[id] {
					task.Links[id] = false
				}
				return ok, nil
			}
			task.Links[id] = true
			return ok, nil
		}
		if in.Action == "remove" {
			return ok, nil
		}
		return nil, shareMissing
	default:
		return nil, shareProblem{400, "invalidRequest"}
	}
}
func startSharing(ws workspaces, dir string) {
	s := &sharingService{path: filepath.Join(dir, "shared-tags.json"), gateways: []*gateway{ws.primary}, wake: make(chan struct{}, 1)}
	for _, g := range ws.byOrigin {
		s.gateways = append(s.gateways, g)
	}
	for _, g := range s.gateways {
		g.sharing = s
		if client, ok := g.engine.(interface{ StartUpdates(mobile.UpdateListener) }); ok {
			client.StartUpdates(updateListener{func() { s.changed(); g.signal() }})
		}
	}
	go s.run()
}
