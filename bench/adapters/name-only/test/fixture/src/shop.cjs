"use strict";

const { total } = require("./other");

function* walk(items) {
    yield items;
}

const Order = class Inner extends Base {
    total() {
        return 1;
    }
};

const helpers = {
    key: 1,
    async price(order) {
        return order;
    },
};

exports.walk = walk;
module.exports.rate = 1;
Order.prototype.reset = function () {};
$scope = 1;
var $menu = 1;
const other = require("./other");
let requireLater = 1;

it("a class of things", () => {
    for (const thing of things) {
        thing.total();
    }
});
