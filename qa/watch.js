go('inbox');await togglePref('inbox');qassert(state.prefs.inbox,'watch not active');return sized();
