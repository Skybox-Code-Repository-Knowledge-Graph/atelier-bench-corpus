package tests

// The refusing wrapper around the status table, from both sides: an order
// under repair can be completed, an order still at the counter cannot.

import (
	"errors"
	"testing"

	"atelier.example/lane/core/failure"
)

func TestCompleteClosesAnOrderUnderRepair(t *testing.T) {
	repairing := seeded().Orders[2]
	moves := len(repairing.Log)
	if err := repairing.Complete("bench"); err != nil {
		t.Fatalf("order %d should complete: %v", repairing.ID, err)
	}
	if repairing.IsOpen() || len(repairing.Log) != moves+1 {
		t.Errorf("status %s after %d log entries, want one more entry and a closed order", repairing.Status, len(repairing.Log))
	}
}

func TestCompleteRefusesAnOrderAtTheCounter(t *testing.T) {
	received := seeded().Orders[3]
	if refused := received.Complete("counter"); !errors.Is(refused, failure.ErrIllegalTransition) {
		t.Errorf("refusal = %v, want the illegal-transition sentinel", refused)
	}
	if !received.IsOpen() || len(received.Log) != 0 {
		t.Errorf("a refused order moved: status %s, log %v", received.Status, received.Log)
	}
}
