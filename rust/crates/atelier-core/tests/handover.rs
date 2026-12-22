//! A courier reaches `Party` by two paths, and the rota lists its runners.

use atelier_core::support::courier_rota::CourierRota;
use atelier_core::support::handover::{Courier, Runner};

#[test]
fn a_courier_has_one_badge_whichever_supertrait_leads_to_it() {
    let sam = Runner::new("Sam", 2);
    let courier: &dyn Courier = &sam;

    assert_eq!(
        courier.carry("laptop 7"),
        ["runner Sam takes laptop 7", "runner Sam gives laptop 7"]
    );
    assert_eq!(courier.tag(), "[runner Sam]");
}

#[test]
fn the_rota_lists_every_runner_in_order() {
    let rota = CourierRota::new(vec![Runner::new("Sam", 2), Runner::new("Nel", 1)]);

    assert_eq!(rota.board(), ["Sam at desk 2", "Nel at desk 1"]);
    assert!(CourierRota::default().board().is_empty());
}
