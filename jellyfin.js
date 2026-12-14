/**
 * Musica Extension - Jellyfin Media Server
 * Protocol v4: User-hosted Jellyfin audio streaming with X-Emby-Token headers.
 */
globalThis.jellyfin = {
  _config: { serverUrl: '', apiKey: '', userId: '' },
  _resolveTitle: '',
  _resolveArtist: '',

  setConfig: function(jsonStr) {
    try {
      var cfg = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
      if (cfg && typeof cfg === 'object') {
        this._config = {
          serverUrl: String(cfg.serverUrl || '').replace(/\/+$/, ''),
          apiKey: String(cfg.apiKey || ''),
          userId: String(cfg.userId || '')
        };
      }
    } catch (e) {}
  },

  _isConfigured: function() {
    return this._config.serverUrl.indexOf('http') === 0 &&
      this._config.apiKey.length > 0;
  },

  _headers: function() {
    return {
      'X-Emby-Token': this._config.apiKey,
      'Accept': 'application/json'
    };
  },

  getSearchRequests: function(query) {
    if (!this._isConfigured()) return [];
    var userPart = this._config.userId ? ('/Users/' + encodeURIComponent(this._config.userId)) : '';
    return [
      {
        url: this._config.serverUrl + userPart + '/Items?Recursive=true&IncludeItemTypes=Audio&Limit=25&SearchTerm=' +
          encodeURIComponent(query || ''),
        method: 'GET',
        headers: this._headers()
      }
    ];
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var items = (data && data.Items) ? data.Items : [];
      var base = this._config.serverUrl;
      var out = [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (!it || !it.Id) continue;
        var artist = (it.Artists && it.Artists.length > 0) ? it.Artists.join(', ') : (it.AlbumArtist || 'Unknown Artist');
        var ticks = parseInt(it.RunTimeTicks || 0, 10);
        var durationMs = ticks > 0 ? Math.round(ticks / 10000) : 180000;
        out.push({
          id: 'jellyfin_' + it.Id,
          resourceId: String(it.Id),
          title: it.Name || 'Unknown',
          artist: artist,
          album: it.Album || '',
          albumArt: base + '/Items/' + encodeURIComponent(it.Id) + '/Images/Primary?maxWidth=600&api_key=' + encodeURIComponent(this._config.apiKey),
          durationMs: durationMs,
          type: 'song',
          source_extension: 'jellyfin',
          apiIndex: i,
          api_index: i
        });
      }
      return JSON.stringify(out);
    } catch (e) {
      return '[]';
    }
  },

  getTrackResolveRequests: function(resourceId) {
    if (!this._isConfigured() || !resourceId) return [];
    return [
      {
        url: this._config.serverUrl + '/Items/' + encodeURIComponent(String(resourceId)),
        method: 'GET',
        headers: this._headers()
      }
    ];
  },

  getResolveRequests: function(title, artist, durationSeconds) {
    if (!this._isConfigured()) return [];
    this._resolveTitle = title || '';
    this._resolveArtist = artist || '';
    var q = ((title || '') + ' ' + (artist || '')).trim();
    return [
      {
        url: this._config.serverUrl + '/Items?Recursive=true&IncludeItemTypes=Audio&Limit=5&SearchTerm=' +
          encodeURIComponent(q),
        method: 'GET',
        headers: this._headers()
      }
    ];
  },

  processResolveResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var base = this._config.serverUrl;
      if (data && data.Id && !data.Items) {
        return JSON.stringify({
          url: base + '/Audio/' + encodeURIComponent(data.Id) + '/stream?static=true',
          headers: this._headers(),
          streamType: 'progressive'
        });
      }
      var items = (data && data.Items) ? data.Items : [];
      var targetTitle = this._normalise(this._resolveTitle);
      var targetArtist = this._normalise(this._resolveArtist).split(' ')[0] || '';
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var t = this._normalise(it.Name || '');
        var a = this._normalise((it.Artists && it.Artists.join(' ')) || it.AlbumArtist || '');
        if (targetArtist && a.indexOf(targetArtist) === -1) continue;
        if (t === targetTitle || t.indexOf(targetTitle) !== -1 || targetTitle.indexOf(t) !== -1) {
          return JSON.stringify({
            url: base + '/Audio/' + encodeURIComponent(it.Id) + '/stream?static=true',
            headers: this._headers(),
            streamType: 'progressive'
          });
        }
      }
    } catch (e) {}
    return '';
  },

  _normalise: function(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
};
