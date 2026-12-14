/**
 * Musica Extension - Bandcamp Engine
 * Protocol v4: Fuzzy search, track-page multi-step resolve, and waterfall fallback.
 */
globalThis.bandcamp = {
  _resolveTitle: '',
  _resolveArtist: '',

  getSearchUrl: function(query) {
    return 'https://bandcamp.com/api/fuzzysearch/1/app_autocomplete?q=' +
      encodeURIComponent(query || '');
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var tracks = [];
      if (data && data.results && data.results.length > 0) {
        for (var i = 0; i < data.results.length; i++) {
          var item = data.results[i];
          if (item.type !== 't') continue;

          var trackUrl = item.url || '';
          var lastHttps = trackUrl.lastIndexOf('https://');
          if (lastHttps !== -1 && lastHttps > 0) {
            trackUrl = trackUrl.substring(lastHttps);
          }

          tracks.push({
            id: 'bandcamp_' + item.id,
            resourceId: trackUrl,
            title: item.name,
            artist: item.band_name || 'Unknown Artist',
            album: item.album_name || '',
            albumArt: item.img || '',
            durationMs: 180000,
            type: 'song',
            source_extension: 'bandcamp',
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

  getTrackResolveUrls: function(trackUrl) {
    return trackUrl ? [trackUrl] : [];
  },

  getResolveUrl: function(title, artist, durationSeconds) {
    this._resolveTitle = title || '';
    this._resolveArtist = artist || '';
    var q = ((title || '') + ' ' + (artist || '')).trim();
    return 'https://bandcamp.com/api/fuzzysearch/1/app_autocomplete?q=' + encodeURIComponent(q);
  },

  processResolveResponse: function(body) {
    try {
      var trimmed = String(body || '').trim();
      // Step 1: Autocomplete JSON -> pick best matching track URL and request HTML page
      if (trimmed.charAt(0) === '{') {
        var data = JSON.parse(trimmed);
        var results = (data && data.results) ? data.results : [];
        var targetTitle = this._normalise(this._resolveTitle);
        var targetArtist = this._normalise(this._resolveArtist);
        var anchor = targetArtist.split(' ')[0] || '';
        var best = null;
        var bestScore = -1;
        for (var i = 0; i < results.length; i++) {
          var item = results[i];
          if (item.type !== 't' || !item.url) continue;
          var t = this._normalise(item.name || '');
          var a = this._normalise(item.band_name || '');
          if (anchor.length > 1 && a.indexOf(anchor) === -1 && t.indexOf(anchor) === -1) continue;
          var score = 0;
          if (t === targetTitle) score += 80;
          else if (t.indexOf(targetTitle) !== -1 || targetTitle.indexOf(t) !== -1) score += 30;
          if (score > bestScore) {
            bestScore = score;
            best = item;
          }
        }
        if (best && bestScore >= 30) {
          var trackUrl = best.url;
          var lastHttps = trackUrl.lastIndexOf('https://');
          if (lastHttps !== -1 && lastHttps > 0) {
            trackUrl = trackUrl.substring(lastHttps);
          }
          return JSON.stringify({
            nextRequest: { url: trackUrl, method: 'GET' }
          });
        }
        return '';
      }

      // Step 2: Bandcamp track HTML -> extract progressive MP3 stream
      var match = body.match(/&quot;mp3-128&quot;\s*:\s*&quot;(https?:[\s\S]*?)&quot;/);
      if (!match) {
        match = body.match(/"mp3-128"\s*:\s*"(https?:[^"]+)"/);
      }
      if (match) {
        return match[1].replace(/&amp;/g, '&').replace(/\\\//g, '/');
      }
    } catch (e) {}
    return '';
  },

  canHandleUrl: function(url) {
    var lower = String(url || '').toLowerCase();
    return lower.indexOf('bandcamp.com/track/') !== -1;
  },

  getUrlResolveUrl: function(url) {
    return url;
  },

  processUrlResponse: function(body) {
    try {
      var titleMatch = body.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i);
      var imgMatch = body.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i);
      var mp3Match = body.match(/&quot;mp3-128&quot;\s*:\s*&quot;(https?:[\s\S]*?)&quot;/);
      if (!titleMatch) return '';
      var rawTitle = titleMatch[1];
      var parts = rawTitle.split(', by ');
      var title = parts[0] || rawTitle;
      var artist = parts.length > 1 ? parts[1] : 'Bandcamp Artist';
      return JSON.stringify({
        id: 'bandcamp_url_' + Math.abs(rawTitle.length * 131),
        title: title.trim(),
        artist: artist.trim(),
        albumArt: imgMatch ? imgMatch[1] : '',
        streamUrl: mp3Match ? mp3Match[1].replace(/&amp;/g, '&') : '',
        source_extension: 'bandcamp'
      });
    } catch (e) {
      return '';
    }
  },

  _normalise: function(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  },

  getFallbackResults: function(query) {
    return '[]';
  }
};
