package main

import (
	"crypto/md5"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"maps"
	"os"
	"slices"
	"strings"
	"time"
	"unicode/utf16"

	core "github.com/CamilleHbp/sync-core"
)

// Each copy maps private field version IDs to canonical versions. Comparing
// heads retires only versions that this particular replica previously observed.
type taskCopy struct {
	Local     string
	Active    bool
	Heads     map[string]map[string]string
	Final     map[string]map[string]string
	RemovedAt map[string]string
	Tags      []string // shared associations last delivered to this replica
}
type sharedTask struct {
	Fields             map[string]map[string]string
	Links              map[string]bool // false is a removal tombstone
	Copies             map[string]*taskCopy
	Parent, Occurrence string
}

func newCopy(id string) *taskCopy {
	return &taskCopy{Local: id, Active: true, Heads: map[string]map[string]string{}}
}
func (g *gateway) shareRecords() (map[string]core.Record, error) {
	var out struct{ State core.ClientView }
	if err := g.replica("state", struct{}{}, &out); err != nil || !out.State.Authenticated {
		return nil, errors.New("workspace unavailable")
	}
	records := map[string]core.Record{}
	for _, r := range out.State.Records {
		records[r.ID] = r
	}
	return records, nil
}
func (t *sharedTask) visible(d *sharingState, p string) bool {
	for id, linked := range t.Links {
		if linked && d.Tags[id].Members[p].Active {
			return true
		}
	}
	return false
}
func (d *sharingState) freezeDepartures() {
	for _, t := range d.Tasks {
		for p, c := range t.Copies {
			if c.Active && c.Final == nil && !t.visible(d, p) {
				c.Final = map[string]map[string]string{}
				for field, heads := range t.Fields {
					c.Final[field] = maps.Clone(heads)
				}
			}
		}
	}
}
func (d *sharingState) copyOf(p, local string) (string, *sharedTask) {
	for id, t := range d.Tasks {
		if c := t.Copies[p]; c != nil && c.Local == local {
			return id, t
		}
	}
	return "", nil
}
func recordTags(r core.Record) []string {
	var tags []string
	_ = json.Unmarshal([]byte(r.Value("tags")), &tags)
	return tags
}
func (d *sharingState) retire(profile, id, kind string) {
	if d.Retired == nil {
		d.Retired = map[string]map[string]string{}
	}
	if d.Retired[profile] == nil {
		d.Retired[profile] = map[string]string{}
	}
	d.Retired[profile][id] = kind
}

// A recurring occurrence derives its identity from its parent's local identity.
func parentFirst[T any](items map[string]T, parent func(T) string) []T {
	seen := map[string]bool{}
	ordered := make([]T, 0, len(items))
	var visit func(string)
	visit = func(id string) {
		item, found := items[id]
		if !found || seen[id] {
			return
		}
		seen[id] = true
		if prev := parent(item); prev != "" {
			visit(prev)
		}
		ordered = append(ordered, item)
	}
	for id := range items {
		visit(id)
	}
	return ordered
}
func (d *sharingState) ingest(p string, records map[string]core.Record) {
	for _, r := range parentFirst(records, func(r core.Record) string { return r.Value("parentId") }) {
		if d.Retired[p][r.ID] != "" || r.Kind != "task" || r.Value("title") == "" {
			continue
		}
		_, t := d.copyOf(p, r.ID)
		if r.Value("deleted") == "true" && (t == nil || t.Parent == "" || r.Value("retracted") != "true") {
			continue
		}
		if t != nil && (!t.Copies[p].Active || t.Copies[p].Final != nil || !t.visible(d, p)) {
			continue
		}
		links := []string{}
		for _, tag := range recordTags(r) {
			if id, _ := d.memberTag(p, tag); id != "" {
				links = append(links, id)
			}
		}
		if t == nil && len(links) == 0 {
			continue
		}
		if t == nil {
			parent, previous := d.copyOf(p, r.Value("parentId"))
			if previous != nil && !previous.visible(d, p) {
				parent = ""
			}
			date := r.Value("dueDate")
			if parent != "" && r.ID == occurrenceID(r.Value("parentId"), date) {
				for _, candidate := range d.Tasks {
					if candidate.Parent == parent && candidate.Occurrence == date && candidate.visible(d, p) {
						t = candidate
						break
					}
				}
			}
			if t == nil {
				t = &sharedTask{Fields: map[string]map[string]string{}, Links: map[string]bool{}, Copies: map[string]*taskCopy{}, Parent: parent, Occurrence: date}
				d.Tasks[core.RandomID()] = t
			}
			if old := t.Copies[p]; old != nil && old.Local != r.ID {
				continue
			}
			t.Copies[p] = newCopy(r.ID)
		}
		if !r.Conflict("tags") {
			for _, previous := range t.Copies[p].Tags {
				member := d.Tags[previous].Members[p]
				if t.Links[previous] && member.Active && records[member.Local].Value("deleted") != "true" && !slices.Contains(links, previous) {
					t.Links[previous] = false
				}
			}
		}
		for _, id := range links {
			removedAt := t.Copies[p].RemovedAt[id]
			heads := r.Fields["tags"]
			freshAddition := removedAt != "" && len(heads) == 1 && heads[0].ID != removedAt
			if _, seen := t.Links[id]; !seen || freshAddition {
				t.Links[id] = true
			}
		}
		c := t.Copies[p]
		for field, heads := range r.Fields {
			switch field {
			case "tags", "parentId", "deleted":
				continue
			}
			if t.Fields[field] == nil {
				t.Fields[field] = map[string]string{}
			}
			seen := map[string]string{}
			for _, v := range heads {
				canonical := c.Heads[field][v.ID]
				if canonical == "" {
					canonical = core.RandomID()
					t.Fields[field][canonical] = v.Value
				}
				seen[v.ID] = canonical
			}
			for local, canonical := range c.Heads[field] {
				if _, ok := seen[local]; !ok {
					delete(t.Fields[field], canonical)
				}
			}
			c.Heads[field] = seen
		}
	}
	d.freezeDepartures()
}
func occurrenceID(parent, date string) string {
	id := md5.Sum([]byte(parent + ":" + date))
	id[6] = id[6]&15 | 48
	id[8] = id[8]&63 | 128
	return fmt.Sprintf("%x-%x-%x-%x-%x", id[:4], id[4:6], id[6:8], id[8:10], id[10:])
}
func (d *sharingState) project(p string, records map[string]core.Record) {
	emit := func(id, kind, field, v string, replaces []string) string {
		o := core.Operation{ID: core.RandomID(), Record: id, Kind: kind, Field: field, Value: v, Replaces: replaces}
		d.Pending[p] = append(d.Pending[p], o)
		return o.ID
	}
	set := func(id, kind, field, v string) {
		r := records[id]
		if len(r.Fields[field]) == 1 && r.Value(field) == v {
			return
		}
		ids := []string{}
		for _, h := range r.Fields[field] {
			ids = append(ids, h.ID)
		}
		emit(id, kind, field, v, ids)
	}
	for id, kind := range d.Retired[p] {
		if records[id].ID != "" {
			set(id, kind, "deleted", "true")
		}
	}
	usedNames := map[string]bool{}
	for _, r := range records {
		if r.Kind == "tag" && r.Value("deleted") != "true" {
			usedNames[strings.ToLower(strings.TrimSpace(r.Value("name")))] = true
		}
	}
	for _, tag := range d.Tags {
		m, ok := tag.Members[p]
		if !ok {
			continue
		}
		r := records[m.Local]
		if !m.Active {
			continue
		}
		if r.ID == "" {
			name := tag.Name
			for n := 2; usedNames[strings.ToLower(strings.TrimSpace(name))]; n++ {
				suffix := fmt.Sprintf(" (%d)", n)
				base := []rune(tag.Name)
				for len(utf16.Encode(base))+len(suffix) > 100 && len(base) > 0 {
					base = base[:len(base)-1]
				}
				name = string(base) + suffix
			}
			usedNames[strings.ToLower(strings.TrimSpace(name))] = true
			set(m.Local, "tag", "name", name)
			set(m.Local, "tag", "icon", tag.Icon)
			set(m.Local, "tag", "color", tag.Color)
		}
		set(m.Local, "tag", "deleted", "false")
	}
	for _, t := range parentFirst(d.Tasks, func(t *sharedTask) string { return t.Parent }) {
		visible := t.visible(d, p)
		c := t.Copies[p]
		if c != nil && c.Final != nil {
			visible = false
		}
		if !visible && (c == nil || !c.Active) {
			continue
		}
		parent := ""
		if pt := d.Tasks[t.Parent]; pt != nil && pt.visible(d, p) && pt.Copies[p] != nil {
			parent = pt.Copies[p].Local
		}
		if visible && (c == nil || !c.Active) {
			id := core.RandomID()
			if parent != "" {
				id = occurrenceID(parent, t.Occurrence)
				if records[id].ID != "" {
					id = core.RandomID()
				}
			}
			c = newCopy(id)
			t.Copies[p] = c
		}
		r := records[c.Local]
		tags := []string{}
		for _, id := range recordTags(r) {
			shared := false
			for _, tag := range d.Tags {
				if tag.Members[p].Local == id {
					shared = true
					break
				}
			}
			if !shared && d.Retired[p][id] == "" && records[id].Kind == "tag" && records[id].Value("deleted") != "true" {
				tags = append(tags, id)
			}
		}
		c.Tags = nil
		for id, linked := range t.Links {
			m := d.Tags[id].Members[p]
			if visible && linked && m.Active {
				c.Tags = append(c.Tags, id)
				tags = append(tags, m.Local)
			}
		}
		if !visible {
			// A new private identity isolates later offline writes to the former shared copy.
			d.retire(p, c.Local, "task")
			set(c.Local, "task", "deleted", "true")
			c.Active = false
			if len(tags) == 0 {
				c.Final = nil
				continue
			}
			c = &taskCopy{Local: core.RandomID(), Heads: map[string]map[string]string{}, Final: c.Final}
			t.Copies[p].Final = nil
			r = core.Record{}
		}
		// Preserve private ordering and avoid generating edits when only order differs.
		sorted := slices.Clone(tags)
		slices.Sort(sorted)
		old := recordTags(r)
		slices.Sort(old)
		tagVersion := ""
		if len(r.Fields["tags"]) == 1 {
			tagVersion = r.Fields["tags"][0].ID
		}
		if !slices.Equal(sorted, old) || len(r.Fields["tags"]) > 1 {
			v, _ := json.Marshal(tags)
			replaces := []string{}
			for _, v := range r.Fields["tags"] {
				replaces = append(replaces, v.ID)
			}
			tagVersion = emit(c.Local, "task", "tags", string(v), replaces)
		}
		if visible {
			c.RemovedAt = map[string]string{}
			for id, linked := range t.Links {
				if !linked && d.Tags[id].Members[p].Active {
					c.RemovedAt[id] = tagVersion
				}
			}
		}
		fields := t.Fields
		if c.Final != nil {
			fields = c.Final
		}
		for field, values := range fields {
			mapping := c.Heads[field]
			if mapping == nil {
				mapping = map[string]string{}
				c.Heads[field] = mapping
			}
			stale := []string{}
			existing := map[string]bool{}
			for _, h := range r.Fields[field] {
				canonical := mapping[h.ID]
				if _, keep := values[canonical]; keep {
					existing[canonical] = true
				} else {
					stale = append(stale, h.ID)
					delete(mapping, h.ID)
				}
			}
			for _, canonical := range slices.Sorted(maps.Keys(values)) {
				if existing[canonical] {
					continue
				}
				local := emit(c.Local, "task", field, values[canonical], stale)
				stale = nil
				mapping[local] = canonical
			}
			if len(stale) > 0 && len(values) > 0 {
				canonical := slices.Sorted(maps.Keys(values))[0]
				for local, k := range mapping {
					if k == canonical {
						stale = append(stale, local)
						delete(mapping, local)
					}
				}
				local := emit(c.Local, "task", field, values[canonical], stale)
				mapping[local] = canonical
			}
		}
		if parent != "" && r.Value("parentId") != parent {
			set(c.Local, "task", "parentId", parent)
		}
		retracted := t.Parent != "" && len(fields["retracted"]) > 0
		for _, value := range fields["retracted"] {
			if value != "true" {
				retracted = false
			}
		}
		set(c.Local, "task", "deleted", fmt.Sprint(retracted))
		if !visible {
			c.Active = false
			c.Final = nil
		}
	}
}
func (s *sharingService) run() {
	ticker := time.NewTicker(20 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-s.wake:
		case <-ticker.C:
		}
		if err := s.reconcile(); err != nil {
			log.Print("Shared tag synchronization pending: ", err)
		}
	}
}
func (s *sharingService) reconcile() error {
	if _, err := os.Stat(s.path); errors.Is(err, os.ErrNotExist) {
		return nil
	}
	// Slow network checks must not hold up an invitation or a revocation.
	previous, err := s.load()
	if err != nil {
		return err
	}
	ready := map[*gateway]sharingProfile{}
	for _, g := range s.gateways {
		profile, err := g.shareProfile()
		if err != nil {
			continue
		}
		involved := false
		for _, tag := range previous.Tags {
			if _, ok := tag.Members[profile.ID]; ok {
				involved = true
				break
			}
		}
		if !involved {
			continue
		}
		var checked struct{ State core.ClientView }
		if err := g.replica("check", struct{}{}, &checked); err == nil && checked.State.Authenticated {
			ready[g] = profile
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	d, err := s.load()
	if err != nil {
		return err
	}
	before, _ := json.Marshal(d)
	available := map[*gateway]string{}
	snapshots := map[string]map[string]core.Record{}
	for g, profile := range ready {
		p := profile.ID
		d.Profiles[p] = profile
		if len(d.Pending[p]) > 0 {
			if err := deliver(g, d.Pending[p]); err != nil {
				continue
			}
			delete(d.Pending, p)
		}
		records, err := g.shareRecords()
		if err != nil {
			continue
		}
		available[g] = p
		snapshots[p] = records
		d.ingest(p, records)
	}
	for p, records := range snapshots {
		d.project(p, records)
	}
	after, _ := json.Marshal(d)
	if string(after) != string(before) {
		if err := core.AtomicJSON(s.path, d); err != nil {
			return err
		}
	}
	for g, p := range available {
		if ops := d.Pending[p]; len(ops) > 0 {
			if err := deliver(g, ops); err != nil {
				log.Print("Shared tag delivery pending: ", err)
				continue
			}
			delete(d.Pending, p)
			if err := core.AtomicJSON(s.path, d); err != nil {
				return err
			}
			g.signal()
		}
	}
	return nil
}
func deliver(g *gateway, ops []core.Operation) error {
	// New records must have a title/name in their first validated batch.
	ops = slices.Clone(ops)
	slices.SortStableFunc(ops, func(a, b core.Operation) int {
		first := func(o core.Operation) int {
			if o.Field == "title" || o.Field == "name" {
				return 0
			}
			return 1
		}
		return first(a) - first(b)
	})
	for len(ops) > 0 {
		size, n := 0, 0
		for n < len(ops) && n < 200 {
			b, _ := json.Marshal(ops[n])
			if n > 0 && size+len(b) > 190000 {
				break
			}
			size += len(b) + 1
			n++
		}
		var result struct{}
		if err := g.replica("apply", map[string]any{"operations": ops[:n]}, &result); err != nil {
			return err
		}
		ops = ops[n:]
	}
	var result struct{}
	return g.replica("sync", struct{}{}, &result)
}
