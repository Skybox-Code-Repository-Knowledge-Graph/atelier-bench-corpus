package tests

import (
	"testing"

	"atelier.example/lane/app"
	"atelier.example/lane/app/commands"
	"atelier.example/lane/core/failure"
)

// Two bench hours at 75.00 plus one 22.00 fan. Only the rush binding adds the
// surcharge, and only on a rush draft.
func TestQuotePricesADraftThroughBothBindings(t *testing.T) {
	cases := []struct {
		name     string
		state    *app.State
		priority string
		want     string
	}{
		{"default binding", app.SeededState(), "rush", "quote (rush, standard): labour, 2 h + part FAN-A1 = 172.00 EUR"},
		{"rush binding", app.SeededRushState(), "rush", "quote (rush, rush): labour, 2 h + part FAN-A1 = 215.00 EUR"},
		{"rush binding, standard draft", app.SeededRushState(), "standard", "quote (standard, rush): labour, 2 h + part FAN-A1 = 172.00 EUR"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, failed := commands.QuoteRepair(c.state, 2, "FAN-A1", c.priority)
			if failed != nil || got != c.want {
				t.Errorf("QuoteRepair = %q, %v, want %q", got, failed, c.want)
			}
			if fan, _ := c.state.Data.Part("FAN-A1"); fan.Stock != 2 || len(c.state.Data.Orders) != 4 {
				t.Errorf("a quote touched the dataset: stock %d, %d orders", fan.Stock, len(c.state.Data.Orders))
			}
		})
	}
}

func TestQuoteRefusesAnUnknownPartOrPriority(t *testing.T) {
	if _, refused := commands.QuoteRepair(app.SeededState(), 2, "NOPE", "rush"); !failure.IsNotFound(refused) {
		t.Errorf("unknown part = %v, want a not-found error", refused)
	}
	if _, refused := commands.QuoteRepair(app.SeededState(), 2, "FAN-A1", "asap"); refused == nil {
		t.Error("an unknown priority was priced")
	}
}
