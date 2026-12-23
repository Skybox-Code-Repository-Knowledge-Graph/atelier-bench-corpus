package commands

import (
	"fmt"
	"strings"

	"atelier.example/lane/app"
	"atelier.example/lane/core/failure"
	"atelier.example/lane/core/models"
	"atelier.example/lane/core/quoting"
	"atelier.example/lane/core/support"
)

// QuoteRepair prices a repair before anyone accepts it: some bench hours and
// one part, at a priority. The order it prices is a DRAFT that is never
// stored, so no stock moves and no dataset row changes. The price comes from
// whichever calculator the container holds, and the line names it.
func QuoteRepair(state *app.State, hours int, sku string, priority string) (string, error) {
	part, found := state.Data.Part(sku)
	if !found {
		return "", failure.NewNotFound("part", sku)
	}
	level, known := support.ParsePriority(priority)
	if !known {
		return "", fmt.Errorf("unknown priority %q", priority)
	}
	draft := &models.RepairOrder{
		Priority:     level,
		LaborMinutes: hours * 60,
		Parts:        []models.PartLine{{PartID: part.ID, SKU: part.SKU, Quantity: 1, UnitPrice: part.UnitPrice}},
	}
	price := state.Container.InvoiceCalculator().Calculate(draft)

	captions := make([]string, 0, 2)
	for _, line := range quoting.Lines(hours, part.SKU) {
		captions = append(captions, line.Caption())
	}
	return fmt.Sprintf("quote (%s, %s): %s = %s", level, state.Container.InvoiceCalculator().Name(),
		strings.Join(captions, " + "), state.Money.Money(price)), nil
}
