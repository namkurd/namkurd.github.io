/* Players who have died: DTFRip.pre(sleeperId) -> "🌹🪦 " to put before their name, '' for everyone else. Add a Sleeper player id and name to the list to mark someone. */
(function () {
  if (window.DTFRip) return;
  var IDS = { '7601': 'Rondale Moore', '128': 'Vincent Jackson', '560': 'Demaryius Thomas', '516': 'Aaron Hernandez', '1123': 'Ronnie Hillman' };
  window.DTFRip = { ids: IDS, has: function (id) { return Object.prototype.hasOwnProperty.call(IDS, String(id)); }, pre: function (id) { return Object.prototype.hasOwnProperty.call(IDS, String(id)) ? '🌹🪦 ' : ''; } };
})();
