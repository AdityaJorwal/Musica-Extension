/**
 * Musica Extension - Jamendo Creative Commons
 * Protocol v4: Search + track/query stream resolution.
 */
globalThis.jamendo = {
  _resolveTitle: '',
  _resolveArtist: '',
  _resolveDurationSec: 0,

  getSearchUrl: function(query) {
    return 'https://api.jamendo.com/v3.0/tracks/?client_id=9edcd9bf&format=json&limit=20&search=' +
      encodeURIComponent(query || '');
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var tracks = [];
      if (data && data.results && data.results.length > 0) {
        for (var i = 0; i < data.results.length; i++) {
          var item = data.results[i];
          if (!item.name || !item.audio) continue;

          tracks.push({
            id: 'jamendo_' + item.id,
            resourceId: String(item.id),
            title: item.name,
            artist: item.artist_name || 'Unknown Artist',
            album: item.album_name || '',
            albumArt: item.album_image || item.image || '',
            durationMs: parseInt(item.duration || 180, 10) * 1000,
            streamUrl: item.audio,
            type: 'song',
            source_extension: 'jamendo',
            apiIndex: i,
            api_index: i
          });
        }
      }
      return JSON.stringify(tracks);
    } catch (e) {
      return '[]';
    }
  },

  getTrackResolveUrls: function(resourceId) {
    if (!resourceId) return [];
    return [
      'https://api.jamendo.com/v3.0/tracks/?client_id=9edcd9bf&format=json&id=' +
        encodeURIComponent(String(resourceId))
    ];
  },

  getResolveUrl: function(title, artist, durationSeconds) {
    this._resolveTitle = title || '';
    this._resolveArtist = artist || '';
    this._resolveDurationSec = parseInt(durationSeconds || 0, 10);
    var q = ((title || '') + ' ' + (artist || '')).trim();
    return 'https://api.jamendo.com/v3.0/tracks/?client_id=9edcd9bf&format=json&limit=5&search=' +
      encodeURIComponent(q);
  },

  processResolveResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var results = (data && data.results) ? data.results : [];
      if (results.length === 0) return '';

      // Direct ID lookup case
      if (results.length === 1 && !this._resolveTitle) {
        return results[0].audio || '';
      }

      var targetTitle = this._normalise(this._resolveTitle);
      var targetArtist = this._normalise(this._resolveArtist);
      var best = null;
      var bestScore = -1;
      for (var i = 0; i < results.length; i++) {
        var item = results[i];
        if (!item.audio) continue;
        var t = this._normalise(item.name || '');
        var a = this._normalise(item.artist_name || '');
        var score = 0;
        if (targetArtist && a.indexOf(targetArtist.split(' ')[0]) === -1) continue;
        if (t === targetTitle) score += 80;
        else if (t.indexOf(targetTitle) !== -1 || targetTitle.indexOf(t) !== -1) score += 30;
        if (this._resolveDurationSec && item.duration) {
          var delta = Math.abs(parseInt(item.duration, 10) - this._resolveDurationSec);
          if (delta <= 5) score += 15;
          else if (delta > 30) score -= 20;
        }
        if (score > bestScore) {
          bestScore = score;
          best = item;
        }
      }
      if (best && bestScore >= 30) {
        return best.audio || '';
      }
    } catch (e) {}
    return '';
  },

  _normalise: function(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  },

  getFallbackResults: function(query) {
    return '[]';
  }
};
