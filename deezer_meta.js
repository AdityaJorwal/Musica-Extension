/**
 * Musica Extension - Deezer Metadata Engine
 * Protocol v4: Public Deezer catalog search & link metadata (resolves via active STREAMER waterfall).
 */
globalThis.deezer_meta = {
  getSearchUrl: function(query) {
    return 'https://api.deezer.com/search/track?q=' +
      encodeURIComponent(query || '') + '&limit=25';
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var list = (data && data.data) ? data.data : [];
      var tracks = [];
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        if (!item || !item.title) continue;
        var art = '';
        if (item.album) {
          art = item.album.cover_xl || item.album.cover_big || item.album.cover_medium || '';
        }
        tracks.push({
          id: 'deezer_' + item.id,
          title: item.title,
          artist: (item.artist && item.artist.name) ? item.artist.name : 'Unknown Artist',
          album: (item.album && item.album.title) ? item.album.title : '',
          albumArt: art,
          durationMs: (parseInt(item.duration || 180, 10)) * 1000,
          type: 'song',
          source_extension: 'deezer_meta',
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
    return String(url || '').toLowerCase().indexOf('deezer.com/') !== -1;
  },

  getUrlResolveUrl: function(url) {
    var m = String(url || '').match(/\/track\/(\d+)/);
    return m ? ('https://api.deezer.com/track/' + m[1]) : '';
  },

  processUrlResponse: function(body) {
    try {
      var item = JSON.parse(body);
      if (!item || !item.title) return '';
      var art = item.album ? (item.album.cover_xl || item.album.cover_big || '') : '';
      return JSON.stringify({
        id: 'deezer_' + item.id,
        title: item.title,
        artist: (item.artist && item.artist.name) ? item.artist.name : 'Unknown Artist',
        album: (item.album && item.album.title) ? item.album.title : '',
        albumArt: art,
        durationMs: (parseInt(item.duration || 180, 10)) * 1000,
        source_extension: 'deezer_meta'
      });
    } catch (e) {
      return '';
    }
  }
};
