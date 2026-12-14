/**
 * Musica Extension - Internet Archive Audio
 * Protocol v4: Public domain recordings, live concerts, and audio archive.
 */
globalThis.internet_archive = {
  getSearchUrl: function(query) {
    var clean = String(query || '').replace(/[()"]/g, ' ').trim();
    var q = 'mediatype:audio AND (' + clean + ')';
    return 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q) +
      '&fl%5B%5D=identifier,title,creator&rows=15&output=json';
  },

  processSearchResponse: function(body) {
    try {
      var data = JSON.parse(body);
      var docs = (data && data.response && data.response.docs) ? data.response.docs : [];
      var tracks = [];
      for (var i = 0; i < docs.length; i++) {
        var d = docs[i];
        if (!d || !d.identifier || !d.title) continue;
        var title = Array.isArray(d.title) ? d.title[0] : d.title;
        var artist = Array.isArray(d.creator) ? d.creator[0] : (d.creator || 'Internet Archive');
        tracks.push({
          id: 'ia_' + d.identifier,
          resourceId: String(d.identifier),
          title: String(title),
          artist: String(artist),
          album: 'Internet Archive',
          albumArt: 'https://archive.org/services/img/' + encodeURIComponent(d.identifier),
          durationMs: 180000,
          type: 'song',
          source_extension: 'internet_archive',
          apiIndex: i,
          api_index: i
        });
      }
      return JSON.stringify(tracks);
    } catch (e) {
      return '[]';
    }
  },

  getTrackResolveUrls: function(identifier) {
    if (!identifier) return [];
    return ['https://archive.org/metadata/' + encodeURIComponent(String(identifier))];
  },

  processResolveResponse: function(body) {
    try {
      var data = JSON.parse(body);
      if (!data || !data.files || !data.metadata) return '';
      var identifier = data.metadata.identifier;
      if (!identifier) return '';

      var preferred = null;
      var fallback = null;
      for (var i = 0; i < data.files.length; i++) {
        var f = data.files[i];
        if (!f || !f.name) continue;
        var lower = String(f.name).toLowerCase();
        if (lower.endsWith('.mp3') || lower.endsWith('.m4a')) {
          preferred = f.name;
          break;
        }
        if (!fallback && (lower.endsWith('.flac') || lower.endsWith('.ogg'))) {
          fallback = f.name;
        }
      }
      var chosen = preferred || fallback;
      if (!chosen) return '';
      return 'https://archive.org/download/' + encodeURIComponent(identifier) + '/' +
        chosen.split('/').map(encodeURIComponent).join('/');
    } catch (e) {
      return '';
    }
  }
};
