/**
 * Musica Extension - Apple Music / iTunes Metadata Engine
 * Protocol v4: Catalog search & Apple Music track URL lookup (resolves via active STREAMER waterfall).
 */
globalThis.applemusic = {
  getSearchUrl: function(query) {
    return 'https://itunes.apple.com/search?term=' +
      encodeURIComponent(query || '') + '&entity=song&limit=25';
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var results = (data && data.results) ? data.results : [];
      var tracks = [];
      for (var i = 0; i < results.length; i++) {
        var item = results[i];
        if (!item.trackName) continue;
        var art = (item.artworkUrl100 || '')
          .replace('100x100bb', '600x600bb')
          .replace('100x100', '600x600');
        tracks.push({
          id: 'applemusic_' + (item.trackId || i),
          title: item.trackName,
          artist: item.artistName || 'Unknown Artist',
          album: item.collectionName || '',
          albumArt: art,
          durationMs: item.trackTimeMillis || 180000,
          type: 'song',
          source_extension: 'applemusic',
          apiIndex: i,
          api_index: i
        });
      }
      return JSON.stringify(tracks);
    } catch (e) {
      return '[]';
    }
  },

  canHandleUrl: function(url) {
    var lower = String(url || '').toLowerCase();
    return lower.indexOf('music.apple.com/') !== -1 || lower.indexOf('itunes.apple.com/') !== -1;
  },

  getUrlResolveUrl: function(url) {
    var m = String(url || '').match(/[?&]i=(\d+)/);
    var id = m ? m[1] : (String(url || '').split('/').pop() || '').split('?')[0];
    if (!/^\d+$/.test(id)) return '';
    return 'https://itunes.apple.com/lookup?id=' + id;
  },

  processUrlResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var item = (data && data.results && data.results[0]) ? data.results[0] : null;
      if (!item || !item.trackName) return '';
      var art = (item.artworkUrl100 || '').replace('100x100bb', '600x600bb');
      return JSON.stringify({
        id: 'applemusic_' + item.trackId,
        title: item.trackName,
        artist: item.artistName || 'Unknown Artist',
        album: item.collectionName || '',
        albumArt: art,
        durationMs: item.trackTimeMillis || 180000,
        source_extension: 'applemusic'
      });
    } catch (e) {
      return '';
    }
  }
};
