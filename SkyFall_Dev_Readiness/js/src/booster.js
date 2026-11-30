'use strict';
// A tiny fake booster. It only counts how often it was fired.
function createBooster() {
  let count = 0;
  return {
    fire() {
      count += 1;
    },
    get count() {
      return count;
    },
  };
}

module.exports = { createBooster };