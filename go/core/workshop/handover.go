package workshop

// Party is anyone who takes part in handing a device over.
type Party interface {
	Badge() string
}

// Giver hands a device to someone else.
type Giver interface {
	Party
	Give(device string) string
}

// Taker receives a device from someone else.
type Taker interface {
	Party
	Take(device string) string
}

// Courier embeds Giver and Taker, and each of them embeds Party: a DIAMOND of
// interfaces. The method set is a union, so it holds one Badge however many
// paths lead to it. A struct that embeds the same struct twice is different:
// it holds two copies, and selecting a field of theirs is ambiguous.
type Courier interface {
	Giver
	Taker
}

var _ Courier = Runner{}

// Runner carries devices between the counter and the bench.
type Runner struct {
	Name string
}

// Badge is the name on the runner's tag.
func (r Runner) Badge() string {
	return "runner " + r.Name
}

// Give is one half of a handover.
func (r Runner) Give(device string) string {
	return r.Badge() + " gives " + device
}

// Take is the other half.
func (r Runner) Take(device string) string {
	return r.Badge() + " takes " + device
}

// Carry moves a device: the courier takes it, then gives it.
func Carry(courier Courier, device string) []string {
	return []string{courier.Take(device), courier.Give(device)}
}

// Tag reads the badge through the interface the two halves share.
func Tag(party Party) string {
	return "[" + party.Badge() + "]"
}
