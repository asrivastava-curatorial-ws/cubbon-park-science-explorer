import { useEffect, useRef, useState } from 'preact/hooks';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import base from '../assets/map/park-base.json';
import { getTopic, park, topics, type Spot } from '../content';
import { go, href } from '../lib/router';
import { watchFix, type Fix } from '../lib/platform';
import { logEvent } from '../lib/research';
import { distance } from '../lib/time';
import { stampCount, topicProgress } from '../lib/store';
import { t } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { Loupe } from '../components/ui';

type Locating = 'off' | 'finding' | 'on' | 'denied' | 'unavailable';

const numberOf = (spot: Spot) => topics.findIndex((x) => x.id === spot.topic) + 1;

/**
 * The park map. The base layer is plain GeoJSON bundled with the app
 * (src/assets/map/park-base.json), so it works with no signal and no tile server.
 * Shapes are styled by CSS class, which makes the map follow the app's theme.
 */
export function MapScreen({ spot: wanted }: { spot?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const meRef = useRef<{ dot: L.Marker; halo: L.Circle } | null>(null);
  const stopWatch = useRef<(() => void) | null>(null);
  const followed = useRef(false);
  const [selected, setSelected] = useState<string | null>(wanted && getTopic(wanted) ? wanted : null);
  const [locating, setLocating] = useState<Locating>('off');
  const [fix, setFix] = useState<Fix | null>(null);

  useEffect(() => {
    const bounds = L.latLngBounds(park.bounds);
    const map = L.map(el.current!, {
      zoomControl: false,
      attributionControl: false,
      minZoom: 14,
      maxZoom: 20,
      zoomSnap: 0.25,
      maxBounds: bounds.pad(0.6),
      maxBoundsViscosity: 0.7,
      renderer: L.svg({ padding: 0.5 }),
    });
    mapRef.current = map;
    map.fitBounds(bounds.pad(-0.18));

    L.geoJSON(base as GeoJSON.GeoJsonObject, {
      interactive: false,
      style: (f) => ({ className: `mf mf--${f?.properties?.kind ?? 'other'}` }),
      pointToLayer: (f, latlng) =>
        L.marker(latlng, {
          interactive: false,
          keyboard: false,
          icon: L.divIcon({ className: 'map-label', html: `<span>${escapeHtml(String(f.properties?.name ?? ''))}</span>`, iconSize: [0, 0] }),
        }),
    }).addTo(map);

    // the suggested trail: out from VITM, round the stops in order, and back
    const start: L.LatLngTuple = [park.start.lat, park.start.lon];
    const line: L.LatLngTuple[] = [start, ...park.spots.map((s): L.LatLngTuple => [s.lat, s.lon]), start];
    L.polyline(line, { className: 'mf mf--trail', interactive: false }).addTo(map);

    L.marker(start, {
      keyboard: false,
      interactive: false,
      icon: L.divIcon({ className: 'map-start', html: `<span>${escapeHtml(park.start.name)}</span>`, iconSize: [0, 0] }),
    }).addTo(map);

    for (const spot of park.spots) {
      if (!spot.verified) {
        // Not yet checked on site: show where to look, not an exact point.
        L.circle([spot.lat, spot.lon], { radius: spot.radius, className: 'mf mf--zone', interactive: false }).addTo(map);
      }
      const marker = L.marker([spot.lat, spot.lon], {
        title: getTopic(spot.topic)?.short,
        alt: getTopic(spot.topic)?.short,
        icon: L.divIcon({
          className: `map-pin map-pin--${spot.topic}${spot.verified ? '' : ' map-pin--approx'}`,
          html: `<span>${numberOf(spot)}</span>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        }),
      }).addTo(map);
      marker.on('click', () => setSelected(spot.topic));
    }

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el.current!);
    return () => {
      observer.disconnect();
      stopWatch.current?.();
      map.remove();
      mapRef.current = null;
      meRef.current = null;
    };
  }, []);

  // highlight and centre the chosen stop
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    el.current?.querySelectorAll('.map-pin--on').forEach((n) => n.classList.remove('map-pin--on'));
    if (!selected) return;
    el.current?.querySelector(`.map-pin--${selected}`)?.classList.add('map-pin--on');
    const spot = park.spots.find((s) => s.topic === selected);
    if (spot) map.flyTo([spot.lat, spot.lon], Math.max(map.getZoom(), 17.5), { duration: 0.6 });
  }, [selected]);

  // draw the visitor's position
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fix) return;
    const at: L.LatLngTuple = [fix.lat, fix.lon];
    if (!meRef.current) {
      meRef.current = {
        halo: L.circle(at, { radius: fix.accuracy, className: 'mf mf--halo', interactive: false }).addTo(map),
        dot: L.marker(at, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'map-me', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(map),
      };
    } else {
      meRef.current.halo.setLatLng(at).setRadius(fix.accuracy);
      meRef.current.dot.setLatLng(at);
    }
    if (!followed.current && L.latLngBounds(park.bounds).contains(at)) {
      followed.current = true;
      map.flyTo(at, Math.max(map.getZoom(), 17.5), { duration: 0.6 });
    }
  }, [fix]);

  async function toggleLocate() {
    if (locating === 'on' || locating === 'finding') {
      stopWatch.current?.();
      stopWatch.current = null;
      meRef.current?.dot.remove();
      meRef.current?.halo.remove();
      meRef.current = null;
      followed.current = false;
      setFix(null);
      setLocating('off');
      return;
    }
    setLocating('finding');
    logEvent('map_locate');
    stopWatch.current = await watchFix(
      (next) => {
        setFix(next);
        setLocating('on');
      },
      (why) => setLocating(why),
    );
  }

  const topic = getTopic(selected ?? undefined);
  const spot = park.spots.find((s) => s.topic === selected);
  const farFromPark = fix ? distance(fix.lat, fix.lon, park.center[0], park.center[1]) : 0;
  const anyApprox = park.spots.some((s) => !s.verified);

  let message = t('map.hint');
  if (locating === 'denied') message = t('map.denied');
  else if (locating === 'unavailable') message = t('map.unavailable');
  else if (locating === 'finding') message = t('map.locating');
  else if (fix && farFromPark > 2500) message = t('map.outside', { km: (farFromPark / 1000).toFixed(farFromPark > 20000 ? 0 : 1) });
  else if (fix) message = t('map.accuracy', { m: Math.round(fix.accuracy) });

  return (
    <div class="mapscreen">
      <h1 class="visually-hidden">{t('map.title')}</h1>
      <div class="map" ref={el} role="application" aria-label={t('map.title')} />

      <button
        class={`map__locate${locating === 'on' ? ' map__locate--on' : ''}`}
        onClick={toggleLocate}
        aria-pressed={locating === 'on'}
        aria-label={locating === 'on' ? t('map.locateOff') : t('map.locate')}
      >
        <Icon name="locate" />
      </button>

      <div class="map__panel">
        <p class="map__msg" role="status">
          {message}
        </p>
        {topic && spot ? (
          <div class="map__card">
            <Loupe topic={topic} class="map__loupe" />
            <div class="map__cardtext">
              <strong>
                {t('map.stop', { n: numberOf(spot) })}: {topic.short}
              </strong>
              <span>{spot.hint}</span>
              {fix && farFromPark <= 2500 && <span class="map__dist">{t('map.distance', { m: Math.round(distance(fix.lat, fix.lon, spot.lat, spot.lon) / 10) * 10 })}</span>}
            </div>
            <button class="btn btn--primary" onClick={() => go(`/topic/${topic.id}`)}>
              {t('common.open')}
            </button>
          </div>
        ) : null}
        <ol class="map__stops" aria-label={t('map.listLabel')}>
          {park.spots.map((s) => {
            const tp = getTopic(s.topic);
            if (!tp) return null;
            const done = stampCount(topicProgress(tp.id)) === 4;
            return (
              <li key={s.topic}>
                <button class={`stopchip${selected === s.topic ? ' stopchip--on' : ''}${done ? ' stopchip--done' : ''}`} onClick={() => setSelected(s.topic)}>
                  <span class="stopchip__n">{numberOf(s)}</span>
                  {tp.short}
                </button>
              </li>
            );
          })}
        </ol>
        <p class="map__fine">
          {park.sketch ? t('map.schematic') : t('map.attribution')}
          {anyApprox ? ` ${t('map.approx')}` : ''}{' '}
          <a href={href('/more/walk')}>{t('more.walk')}</a>
        </p>
      </div>
    </div>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
