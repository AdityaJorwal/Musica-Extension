/**
 * Musica Extension - Plex Media Server
 * Protocol v4: User-hosted Plex audio library streaming with X-Plex-Token headers.
 */
globalThis.plex = {
  _config: { serverUrl: '', plexToken: '' },
  _resolveTitle: '',
  _resolveArtist: '',

  setConfig: function(jsonStr) {
    try {
      var cfg = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
      if (cfg && typeof cfg === 'object') {
        this._config = {
          serverUrl: String(cfg.serverUrl || '').replace(/\/+$/, ''),
          plexToken: String(cfg.plexToken || '')
        };
      }
    } catch (e) {}
  },

  _isConfigured: function() {
    return this._config.serverUrl.indexOf('http') === 0 &&
      this._config.plexToken.length > 0;
  },

  _headers: function() {
    return {
      'X-Plex-Token': this._config.plexToken,
      'Accept': 'application/json'
    };
  },

  getSearchRequests: function(query) {
    if (!this._isConfigured()) return [];
    return [
      {
        url: this._config.serverUrl + '/search?type=10&query=' + encodeURIComponent(query || ''),
        method: 'GET',
        headers: this._headers()
      }
    ];
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var meta = (data && data.MediaContainer && data.MediaContainer.Metadata) ? data.MediaContainer.Metadata : [];
      var base = this._config.serverUrl;
      var tok = encodeURIComponent(this._config.plexToken);
      var out = [];
      for (var i = 0; i < meta.length; i++) {
        var m = meta[i];
        if (!m || !m.ratingKey) continue;
        var partKey = '';
        if (m.Media && m.Media[0] && m.Media[0].Part && m.Media[0].Part[0]) {
          partKey = m.Media[0].Part[0].key || '';
        }
        var thumb = m.thumb ? (base + m.thumb + '?X-Plex-Token=' + tok) : '';
        out.push({
          id: 'plex_' + m.ratingKey,
          resourceId: partKey || String(m.ratingKey),
          title: m.title || 'Unknown',
          artist: m.grandparentTitle || m.originalTitle || 'Unknown Artist',
          album: m.parentTitle || '',
          albumArt: thumb,
          durationMs: parseInt(m.duration || 180000, 10),
          streamUrl: partKey ? (base + partKey + '?X-Plex-Token=' + tok) : '',
          type: 'song',
          source_extension: 'plex',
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
    if (String(resourceId).indexOf('/library/') === 0) {
      return [{ url: this._config.serverUrl + '/?X-Plex-Token=' + encodeURIComponent(this._config.plexToken), method: 'GET', headers: this._headers() }];
    }
    return [
      {
        url: this._config.serverUrl + '/library/metadata/' + encodeURIComponent(String(resourceId)),
        method: 'GET',
        headers: this._headers()
      }
    ];
  },

  getResolveRequests: function(title, artist, durationSeconds) {
    if (!this._isConfigured()) return [];
    this._resolveTitle = title || '';
    this._resolveArtist = artist || '';
    return this.getSearchRequests(((title || '') + ' ' + (artist || '')).trim());
  },

  processResolveResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var meta = (data && data.MediaContainer && data.MediaContainer.Metadata) ? data.MediaContainer.Metadata : [];
      var base = this._config.serverUrl;
      var targetTitle = this._normalise(this._resolveTitle);
      for (var i = 0; i < meta.length; i++) {
        var m = meta[i];
        var partKey = (m.Media && m.Media[0] && m.Media[0].Part && m.Media[0].Part[0]) ? m.Media[0].Part[0].key : '';
        if (!partKey) continue;
        if (!targetTitle || this._normalise(m.title || '').indexOf(targetTitle) !== -1) {
          return JSON.stringify({
            url: base + partKey,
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
