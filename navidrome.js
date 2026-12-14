/**
 * Musica Extension - Navidrome / OpenSubsonic
 * Protocol v4: User-hosted personal music library via Subsonic API.
 */
globalThis.navidrome = {
  _config: { serverUrl: '', username: '', password: '' },
  _resolveTitle: '',
  _resolveArtist: '',

  setConfig: function(jsonStr) {
    try {
      var cfg = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
      if (cfg && typeof cfg === 'object') {
        this._config = {
          serverUrl: String(cfg.serverUrl || '').replace(/\/+$/, ''),
          username: String(cfg.username || ''),
          password: String(cfg.password || '')
        };
      }
    } catch (e) {}
  },

  _isConfigured: function() {
    return this._config.serverUrl.indexOf('http') === 0 &&
      this._config.username.length > 0 &&
      this._config.password.length > 0;
  },

  _authParams: function() {
    var salt = Math.random().toString(36).slice(2, 10);
    var token = this._md5(this._config.password + salt);
    return 'u=' + encodeURIComponent(this._config.username) +
      '&t=' + encodeURIComponent(token) +
      '&s=' + encodeURIComponent(salt) +
      '&v=1.16.1&c=Musica&f=json';
  },

  getSearchUrls: function(query) {
    if (!this._isConfigured()) return [];
    return [
      this._config.serverUrl + '/rest/search3.view?' + this._authParams() +
      '&songCount=25&albumCount=0&artistCount=0&query=' + encodeURIComponent(query || '')
    ];
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var resp = data['subsonic-response'] || {};
      var songs = (resp.searchResult3 && resp.searchResult3.song) ? resp.searchResult3.song : [];
      var auth = this._authParams();
      var base = this._config.serverUrl;
      var out = [];
      for (var i = 0; i < songs.length; i++) {
        var s = songs[i];
        if (!s || !s.id) continue;
        var art = s.coverArt ? (base + '/rest/getCoverArt.view?' + auth + '&id=' + encodeURIComponent(s.coverArt)) : '';
        out.push({
          id: 'navidrome_' + s.id,
          resourceId: String(s.id),
          title: s.title || 'Unknown',
          artist: s.artist || 'Unknown Artist',
          album: s.album || '',
          albumArt: art,
          durationMs: (parseInt(s.duration || 180, 10)) * 1000,
          type: 'song',
          source_extension: 'navidrome',
          apiIndex: i,
          api_index: i
        });
      }
      return JSON.stringify(out);
    } catch (e) {
      return '[]';
    }
  },

  getTrackResolveUrls: function(resourceId) {
    if (!this._isConfigured() || !resourceId) return [];
    // Ping server or resolve directly via stream.view
    return [
      this._config.serverUrl + '/rest/getSong.view?' + this._authParams() +
      '&id=' + encodeURIComponent(String(resourceId))
    ];
  },

  getResolveUrls: function(title, artist, durationSeconds) {
    if (!this._isConfigured()) return [];
    this._resolveTitle = title || '';
    this._resolveArtist = artist || '';
    var q = ((title || '') + ' ' + (artist || '')).trim();
    return [
      this._config.serverUrl + '/rest/search3.view?' + this._authParams() +
      '&songCount=5&albumCount=0&artistCount=0&query=' + encodeURIComponent(q)
    ];
  },

  processResolveResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var resp = data['subsonic-response'] || {};
      var base = this._config.serverUrl;
      if (resp.song && resp.song.id) {
        return JSON.stringify({
          url: base + '/rest/stream.view?' + this._authParams() + '&id=' + encodeURIComponent(resp.song.id),
          streamType: 'progressive'
        });
      }
      var songs = (resp.searchResult3 && resp.searchResult3.song) ? resp.searchResult3.song : [];
      var targetTitle = this._normalise(this._resolveTitle);
      var targetArtist = this._normalise(this._resolveArtist).split(' ')[0] || '';
      for (var i = 0; i < songs.length; i++) {
        var s = songs[i];
        var t = this._normalise(s.title || '');
        var a = this._normalise(s.artist || '');
        if (targetArtist && a.indexOf(targetArtist) === -1) continue;
        if (t === targetTitle || t.indexOf(targetTitle) !== -1 || targetTitle.indexOf(t) !== -1) {
          return JSON.stringify({
            url: base + '/rest/stream.view?' + this._authParams() + '&id=' + encodeURIComponent(s.id),
            streamType: 'progressive'
          });
        }
      }
    } catch (e) {}
    return '';
  },

  _normalise: function(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  },

  // Compact RFC 1321 MD5 implementation for Subsonic token auth
  _md5: function(str) {
    function cmn(q, a, b, x, s, t) {
      a = (((a + q) | 0) + ((x + t) | 0)) | 0;
      return (((a << s) | (a >>> (32 - s))) + b) | 0;
    }
    function ff(a, b, c, d, x, s, t) { return cmn((b & c) | ((~b) & d), a, b, x, s, t); }
    function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & (~d)), a, b, x, s, t); }
    function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
    function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | (~d)), a, b, x, s, t); }
    var utf8 = unescape(encodeURIComponent(str));
    var n = utf8.length;
    var words = [];
    for (var i = 0; i < n; i++) {
      words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << ((i % 4) * 8);
    }
    words[n >> 2] |= 0x80 << ((n % 4) * 8);
    words[(((n + 8) >> 6) << 4) + 14] = n * 8;
    var a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
    for (var k = 0; k < words.length; k += 16) {
      var oa = a, ob = b, oc = c, od = d;
      for (var j = 0; j < 16; j++) words[k + j] = words[k + j] | 0;
      a = ff(a,b,c,d,words[k+0],7,-680876936); d = ff(d,a,b,c,words[k+1],12,-389564586);
      c = ff(c,d,a,b,words[k+2],17,606105819); b = ff(b,c,d,a,words[k+3],22,-1044525330);
      a = ff(a,b,c,d,words[k+4],7,-176418897); d = ff(d,a,b,c,words[k+5],12,1200080426);
      c = ff(c,d,a,b,words[k+6],17,-1473231341); b = ff(b,c,d,a,words[k+7],22,-45705983);
      a = ff(a,b,c,d,words[k+8],7,1770035416); d = ff(d,a,b,c,words[k+9],12,-1958414417);
      c = ff(c,d,a,b,words[k+10],17,-42063); b = ff(b,c,d,a,words[k+11],22,-1990404162);
      a = ff(a,b,c,d,words[k+12],7,1804603682); d = ff(d,a,b,c,words[k+13],12,-40341101);
      c = ff(c,d,a,b,words[k+14],17,-1502002290); b = ff(b,c,d,a,words[k+15],22,1236535329);
      a = gg(a,b,c,d,words[k+1],5,-165796510); d = gg(d,a,b,c,words[k+6],9,-1069501632);
      c = gg(c,d,a,b,words[k+11],14,643717713); b = gg(b,c,d,a,words[k+0],20,-373897302);
      a = gg(a,b,c,d,words[k+5],5,-701558691); d = gg(d,a,b,c,words[k+10],9,38016083);
      c = gg(c,d,a,b,words[k+15],14,-660478335); b = gg(b,c,d,a,words[k+4],20,-405537848);
      a = gg(a,b,c,d,words[k+9],5,568446438); d = gg(d,a,b,c,words[k+14],9,-1019803690);
      c = gg(c,d,a,b,words[k+3],14,-187363961); b = gg(b,c,d,a,words[k+8],20,1163531501);
      a = gg(a,b,c,d,words[k+13],5,-1444681467); d = gg(d,a,b,c,words[k+2],9,-51403784);
      c = gg(c,d,a,b,words[k+7],14,1735328473); b = gg(b,c,d,a,words[k+12],20,-1926607734);
      a = hh(a,b,c,d,words[k+5],4,-378558); d = hh(d,a,b,c,words[k+8],11,-2022574463);
      c = hh(c,d,a,b,words[k+11],16,1839030562); b = hh(b,c,d,a,words[k+14],23,-35309556);
      a = hh(a,b,c,d,words[k+1],4,-1530992060); d = hh(d,a,b,c,words[k+4],11,1272893353);
      c = hh(c,d,a,b,words[k+7],16,-155497632); b = hh(b,c,d,a,words[k+10],23,-1094730640);
      a = hh(a,b,c,d,words[k+13],4,681279174); d = hh(d,a,b,c,words[k+0],11,-358537222);
      c = hh(c,d,a,b,words[k+3],16,-722521979); b = hh(b,c,d,a,words[k+6],23,76029189);
      a = hh(a,b,c,d,words[k+9],4,-640364487); d = hh(d,a,b,c,words[k+12],11,-421815835);
      c = hh(c,d,a,b,words[k+15],16,530742520); b = hh(b,c,d,a,words[k+2],23,-995338651);
      a = ii(a,b,c,d,words[k+0],6,-198630844); d = ii(d,a,b,c,words[k+7],10,1126891415);
      c = ii(c,d,a,b,words[k+14],15,-1416354905); b = ii(b,c,d,a,words[k+5],21,-57434055);
      a = ii(a,b,c,d,words[k+12],6,1700485571); d = ii(d,a,b,c,words[k+3],10,-1894986606);
      c = ii(c,d,a,b,words[k+10],15,-1051523); b = ii(b,c,d,a,words[k+1],21,-2054922799);
      a = ii(a,b,c,d,words[k+8],6,1873313359); d = ii(d,a,b,c,words[k+15],10,-30611744);
      c = ii(c,d,a,b,words[k+6],15,-1560198380); b = ii(b,c,d,a,words[k+13],21,1309151649);
      a = ii(a,b,c,d,words[k+4],6,-145523070); d = ii(d,a,b,c,words[k+11],10,-1120210379);
      c = ii(c,d,a,b,words[k+2],15,718787259); b = ii(b,c,d,a,words[k+9],21,-343485551);
      a = (a + oa) | 0; b = (b + ob) | 0; c = (c + oc) | 0; d = (d + od) | 0;
    }
    var hex = '';
    var arr = [a, b, c, d];
    for (var m = 0; m < 4; m++) {
      for (var p = 0; p < 4; p++) {
        var byte = (arr[m] >>> (p * 8)) & 0xff;
        hex += (byte < 16 ? '0' : '') + byte.toString(16);
      }
    }
    return hex;
  }
};
