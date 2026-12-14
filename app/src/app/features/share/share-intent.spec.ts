import { parseSharedLocation } from './share-intent';

describe('parseSharedLocation', () => {
  it('reads geo: URIs', () => expect(parseSharedLocation('geo:36.85,28.27?q=Marmaris')).toEqual({ lat: 36.85, lon: 28.27, name: 'Marmaris' }));
  it('reads Google Maps @lat,lon links', () =>
    expect(parseSharedLocation('Kahve https://www.google.com/maps/place/X/@39.9208,32.8541,17z')).toEqual({ lat: 39.9208, lon: 32.8541, name: 'Kahve' }));
  it('reads q= and ll= parameters', () => {
    expect(parseSharedLocation('https://maps.apple.com/?ll=37.03,27.43&q=Bodrum')).toEqual({ lat: 37.03, lon: 27.43, name: 'Bodrum' });
    expect(parseSharedLocation('https://maps.google.com/?q=36.62,29.11')).toEqual({ lat: 36.62, lon: 29.11, name: null });
  });
  it('rejects text without coordinates', () => expect(parseSharedLocation('hello')).toBeNull());
});
