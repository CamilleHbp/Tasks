package tasks

import (
	core "github.com/CamilleHbp/sync-core"
	"testing"
)

func TestCategoryIconOperation(t *testing.T) {
	for _, value := range []string{"tag", "cinema", "future-icon"} {
		if err := validateOperation(core.Operation{Kind: "tag", Field: "icon", Value: value}); err != nil {
			t.Fatal(value, err)
		}
	}
	if err := validateOperation(core.Operation{Kind: "tag", Field: "icon", Value: "../../secret"}); err == nil {
		t.Fatal("path should not be accepted as an icon ID")
	}
}

func TestRolledToOperation(t *testing.T) {
	for _, value := range []string{"", "2028-02-29", "2027-02-29", "true"} {
		err := validateOperation(core.Operation{Kind: "task", Field: "rolledTo", Value: value})
		if (err == nil) != (value == "" || value == "2028-02-29") {
			t.Errorf("unexpected validation for %q: %v", value, err)
		}
	}
}

func TestRolloverOperation(t *testing.T) {
	for _, value := range []string{"true", "false"} {
		if err := validateOperation(core.Operation{Kind: "task", Field: "rollover", Value: value}); err != nil {
			t.Fatal(err)
		}
	}
	if err := validateOperation(core.Operation{Kind: "task", Field: "rollover", Value: "yes"}); err == nil {
		t.Fatal("invalid rollover accepted")
	}
}
