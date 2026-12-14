/**
 * Musica Extension - Audius Open Streaming
 * Protocol v4: Public Discovery API search, track resolution, and URL handling.
 */
globalThis.audius = {
  _resolveTitle: '',
  _resolveArtist: '',
  _resolveDurationSec: 0,

  getSearchUrls: function(query) {
    var q = encodeURIComponent((query || '').trim());
    return [
      'https://api.audius.co/v1/tracks/search?query=' + q + '&app_name=Musica',
      'https://discoveryprovider.audius.co/v1/tracks/search?query=' + q + '&app_name=Musica'
    ];
  },

  processSearchResponse: function(body) {
    try {
      var parsed = JSON.parse(body);
      var list = parsed && parsed.data ? parsed.data : [];
      var tracks = [];
      for (var i = 0; i < Math.min(list.length, 25); i++) {
        var item = list[i];
        if (!item || !item.id || !item.title || item.is_streamable === false) continue;
        var art = '';
        if (item.artwork) {
          art = item.artwork['480x480'] || item.artwork['150x150'] || item.artwork['1000x1000'] || '';
        }
        tracks.push({
          id: 'audius_' + item.id,
          resourceId: String(item.id),
          title: item.title,
          artist: (item.user && item.user.name) ? item.user.name : 'Unknown Artist',
          album: 'Audius',
          albumArt: art,
          durationMs: (parseInt(item.duration || 180, 10)) * 1000,
          streamUrl: 'https://api.audius.co/v1/tracks/' + encodeURIComponent(item.id) + '/stream?app_name=Musica',
          type: 'song',
          source_extension: 'audius',
          apiIndex: i,
          api_index: i
        });
      }
      return JSON.stringify(tracks);
    } catch (e) {
      return '[]';
    }
  },

  getTrackResolveUrls: function(resourceId) {
    if (!resourceId) return [];
    var id = encodeURIComponent(String(resourceId));
    return [
      'https://api.audius.co/v1/tracks/' + id + '?app_name=Musica',
      'https://discoveryprovider.audius.co/v1/tracks/' + id + '?app_name=Musica'
    ];
  },

  getResolveUrls: function(title, artist, durationSeconds) {
    this._resolveTitle = title || '';
    this._resolveArtist = artist || '';
    this._resolveDurationSec = parseInt(durationSeconds || 0, 10);
    var q = encodeURIComponent(((title || '') + ' ' + (artist || '')).trim());
    return [
      'https://api.audius.co/v1/tracks/search?query=' + q + '&app_name=Musica',
      'https://discoveryprovider.audius.co/v1/tracks/search?query=' + q + '&app_name=Musica'
    ];
  },

  processResolveResponse: function(body) {
    try {
      var parsed = JSON.parse(body);
      var data = parsed ? parsed.data : null;
      if (!data) return '';

      // Single track object from getTrackResolveUrls
      if (!Array.isArray(data) && data.id) {
        if (data.is_streamable === false) return '';
        return JSON.stringify({
          url: 'https://api.audius.co/v1/tracks/' + encodeURIComponent(data.id) + '/stream?app_name=Musica',
          streamType: 'progressive',
          quality: '320kbps'
        });
      }

      // Search array from getResolveUrls
      if (Array.isArray(data) && data.length > 0) {
        var best = null;
        var bestScore = -1;
        for (var i = 0; i < data.length; i++) {
          var item = data[i];
          if (!item || !item.id || item.is_streamable === false) continue;
          var score = this._scoreCandidate(item);
          if (score > bestScore) {
            bestScore = score;
            best = item;
          }
        }
        if (best && bestScore >= 30) {
          return JSON.stringify({
            url: 'https://api.audius.co/v1/tracks/' + encodeURIComponent(best.id) + '/stream?app_name=Musica',
            streamType: 'progressive',
            quality: '320kbps'
          });
        }
      }
    } catch (e) {}
    return '';
  },

  canHandleUrl: function(url) {
    var lower = String(url || '').toLowerCase();
    return lower.indexOf('audius.co/') !== -1;
  },

  getUrlResolveUrl: function(url) {
    return 'https://api.audius.co/v1/resolve?url=' + encodeURIComponent(url) + '&app_name=Musica';
  },

  processUrlResponse: function(body) {
    try {
      var parsed = JSON.parse(body);
      var item = parsed ? parsed.data : null;
      if (!item || !item.id || !item.title) return '';
      var art = item.artwork ? (item.artwork['480x480'] || item.artwork['150x150'] || '') : '';
      return JSON.stringify({
        id: 'audius_' + item.id,
        resourceId: String(item.id),
        title: item.title,
        artist: (item.user && item.user.name) ? item.user.name : 'Unknown Artist',
        album: 'Audius',
        albumArt: art,
        durationMs: (parseInt(item.duration || 180, 10)) * 1000,
        streamUrl: 'https://api.audius.co/v1/tracks/' + encodeURIComponent(item.id) + '/stream?app_name=Musica',
        source_extension: 'audius'
      });
    } catch (e) {
      return '';
    }
  },

  _scoreCandidate: function(item) {
    var targetTitle = this._normalise(this._resolveTitle);
    var targetArtist = this._normalise(this._resolveArtist);
    var title = this._normalise(item.title || '');
    var artist = this._normalise(item.user ? item.user.name : '');
    var score = 0;

    if (targetArtist) {
      var primaryAnchor = this._normalise(this._resolveArtist.split(/[,;&]|\s+(?:feat|ft|x|and)\s+/i)[0] || '');
      if (primaryAnchor.length > 1 && artist.indexOf(primaryAnchor) === -1 && title.indexOf(primaryAnchor) === -1) {
        return -999;
      }
    }

    if (title === targetTitle) score += 80;
    else if (title.indexOf(targetTitle) !== -1 || targetTitle.indexOf(title) !== -1) score += 30;

    var titleTokens = targetTitle.split(' ');
    for (var i = 0; i < titleTokens.length; i++) {
      if (titleTokens[i] && title.indexOf(titleTokens[i]) !== -1) score += 8;
    }

    if (this._resolveDurationSec && item.duration) {
      var delta = Math.abs(parseInt(item.duration, 10) - this._resolveDurationSec);
      if (delta <= 3) score += 18;
      else if (delta <= 10) score += 8;
      else if (delta > 35) score -= 20;
    }

    var variants = ['remix', 'lofi', 'cover', 'instrumental', 'karaoke', 'slowed', 'reverb', 'sped up'];
    for (var k = 0; k < variants.length; k++) {
      if (title.indexOf(variants[k]) !== -1 && targetTitle.indexOf(variants[k]) === -1) {
        score -= 50;
      }
    }
    return score;
  },

  _normalise: function(v) {
    return String(v || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
};
