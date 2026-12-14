/**
 * Musica Extension - SoundCloud Free Resolver
 * Protocol v4: Multi-clientId failover + progressive & HLS transcoding support.
 */
globalThis.soundcloud = {
  _clientIds: [
    'AIHZZjzO6rIdedSyW65nc3VZfwnq6n8n'
  ],
  _activeClientIndex: 0,

  _clientId: function() {
    return this._clientIds[this._activeClientIndex] || this._clientIds[0];
  },

  getSearchUrls: function(query) {
    var q = encodeURIComponent(query || '');
    var urls = [];
    for (var i = 0; i < this._clientIds.length; i++) {
      urls.push(
        'https://api-v2.soundcloud.com/search/tracks?q=' + q +
        '&client_id=' + this._clientIds[i] + '&limit=12'
      );
    }
    return urls;
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var tracks = [];
      var collection = data.collection || [];

      for (var i = 0; i < collection.length; i++) {
        var track = collection[i];
        if (!track.title) continue;

        tracks.push({
          id: 'soundcloud_' + (track.id || i),
          resourceId: (track.id || '').toString(),
          title: track.title,
          artist: (track.user && track.user.username) ? track.user.username : 'Unknown Artist',
          album: 'SoundCloud Track',
          albumArt: (track.artwork_url || (track.user ? track.user.avatar_url : '') || '').replace('-large.', '-t500x500.'),
          durationMs: track.duration || 180000,
          streamUrl: '',
          type: 'song',
          source_extension: 'soundcloud',
          apiIndex: i,
          api_index: i
        });
      }
      return JSON.stringify(tracks);
    } catch (e) {
      return '[]';
    }
  },

  getTrackResolveUrls: function(trackId) {
    var urls = [];
    for (var i = 0; i < this._clientIds.length; i++) {
      urls.push(
        'https://api-v2.soundcloud.com/tracks/' + encodeURIComponent(trackId) +
        '?client_id=' + this._clientIds[i]
      );
    }
    return urls;
  },

  getResolveUrls: function(title, artist, duration) {
    this._resolveTitle = title || '';
    this._resolveArtist = artist || '';
    this._resolveDurationMs = parseInt(duration || 0, 10) * 1000;
    var query = ((title || '') + ' ' + (artist || '')).trim();
    var urls = [];
    for (var i = 0; i < this._clientIds.length; i++) {
      urls.push(
        'https://api-v2.soundcloud.com/search/tracks?q=' +
        encodeURIComponent(query) + '&client_id=' + this._clientIds[i] + '&limit=5'
      );
    }
    return urls;
  },

  processResolveResponse: function(body) {
    try {
      var data = JSON.parse(body);

      // Final media endpoint response { url: "https://..." }
      if (data && data.url && !data.media && !data.collection) {
        var finalUrl = String(data.url);
        return JSON.stringify({
          url: finalUrl,
          streamType: finalUrl.indexOf('.m3u8') !== -1 ? 'hls' : 'progressive'
        });
      }

      // Case A: Track details response (from getTrackResolveUrls or URL resolve)
      if (data && data.media && data.media.transcodings) {
        return this._pickTranscoding(data.media.transcodings);
      }

      // Case B: Search response (from getResolveUrls)
      if (data && data.collection && data.collection.length > 0) {
        var track = null;
        var bestScore = -1;
        for (var i = 0; i < data.collection.length; i++) {
          var candidate = data.collection[i];
          var score = this._scoreCandidate(candidate);
          if (score > bestScore) {
            bestScore = score;
            track = candidate;
          }
        }
        if (track && bestScore >= 25 && track.media && track.media.transcodings) {
          return this._pickTranscoding(track.media.transcodings);
        }
      }
    } catch (e) {}
    return '';
  },

  _pickTranscoding: function(trans) {
    if (!trans || trans.length === 0) return '';
    var chosen = null;
    for (var j = 0; j < trans.length; j++) {
      if (trans[j].format && trans[j].format.protocol === 'progressive') {
        chosen = trans[j];
        break;
      }
    }
    if (!chosen) {
      for (var k = 0; k < trans.length; k++) {
        if (trans[k].format && trans[k].format.mime_type && trans[k].format.mime_type.indexOf('mp4a') !== -1) {
          chosen = trans[k];
          break;
        }
      }
    }
    if (!chosen) chosen = trans[0];
    if (!chosen || !chosen.url) return '';
    var sep = chosen.url.indexOf('?') === -1 ? '?client_id=' : '&client_id=';
    return JSON.stringify({
      nextRequest: {
        url: chosen.url + sep + this._clientId(),
        method: 'GET'
      }
    });
  },

  canHandleUrl: function(url) {
    var lower = String(url || '').toLowerCase();
    return lower.indexOf('soundcloud.com/') !== -1;
  },

  getUrlResolveUrls: function(url) {
    var urls = [];
    for (var i = 0; i < this._clientIds.length; i++) {
      urls.push(
        'https://api-v2.soundcloud.com/resolve?url=' + encodeURIComponent(url) +
        '&client_id=' + this._clientIds[i]
      );
    }
    return urls;
  },

  processUrlResponse: function(body) {
    try {
      var track = JSON.parse(body);
      if (!track || !track.title) return '';
      return JSON.stringify({
        id: 'soundcloud_' + (track.id || Date.now()),
        resourceId: String(track.id || ''),
        title: track.title,
        artist: (track.user && track.user.username) ? track.user.username : 'Unknown Artist',
        album: 'SoundCloud Track',
        albumArt: (track.artwork_url || (track.user ? track.user.avatar_url : '') || '').replace('-large.', '-t500x500.'),
        durationMs: track.duration || 180000,
        source_extension: 'soundcloud'
      });
    } catch (e) {
      return '';
    }
  },

  _scoreCandidate: function(track) {
    var targetTitle = this._normalise(this._resolveTitle);
    var targetArtist = this._normalise(this._resolveArtist);
    var title = this._normalise(track.title || '');
    var artist = this._normalise(track.user ? track.user.username : '');
    var score = 0;

    if (title === targetTitle) score += 80;
    if (title.indexOf(targetTitle) !== -1 || targetTitle.indexOf(title) !== -1) {
      score += 25;
    }
    var titleTokens = targetTitle.split(' ');
    for (var i = 0; i < titleTokens.length; i++) {
      if (titleTokens[i] && title.indexOf(titleTokens[i]) !== -1) score += 8;
    }
    var artistTokens = targetArtist.split(' ');
    for (var j = 0; j < artistTokens.length; j++) {
      if (artistTokens[j] && artist.indexOf(artistTokens[j]) !== -1) score += 6;
    }
    if (this._resolveDurationMs && track.duration) {
      var delta = Math.abs(parseInt(track.duration, 10) - this._resolveDurationMs);
      if (delta <= 3000) score += 18;
      else if (delta <= 10000) score += 8;
      else if (delta > 45000) score -= 20;
    }

    var versionKeywords = ['female', 'male', 'remix', 'lofi', 'lullaby', 'cover', 'acoustic', 'instrumental', 'karaoke', 'slowed', 'reverb', 'sad version', 'reprise', 'unplugged', 'sped up'];
    for (var k = 0; k < versionKeywords.length; k++) {
      var kw = versionKeywords[k];
      if (title.indexOf(kw) !== -1 && targetTitle.indexOf(kw) === -1) {
        score -= 60;
      }
    }

    return score;
  },

  _normalise: function(value) {
    return (value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
};
