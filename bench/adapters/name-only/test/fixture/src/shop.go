package shop

// func Commented() is no declaration.
import alias "example.test/other"

const Rate, Fee = 1, 2

const (
	Open  = "open"
	Close = "close"
)

type (
	Cents int
)

type Order struct {
	models.Base
	*Line
	ID, Ref string `json:"id"`
	Total   Cents // the sum
}

type Pricer interface {
	Price(order Order) Cents
}

var registry = map[string]Pricer{
	"rush": nil,
}

func Total[T any](items []T) int {
	Local := len(items)
	var (
		Grouped = Local
	)
	return Grouped
}

func (o *Order) Price(
	rate int,
) Cents {
	var Inner = rate
	return Cents(Inner)
}
