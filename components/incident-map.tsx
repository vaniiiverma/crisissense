'use client';

import { MapPin } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type * as Leaflet from 'leaflet';
import type { Incident } from '@/lib/contracts';
import { verifiedMarkers } from '@/lib/incidents';
import type { T } from '@/lib/i18n';
import { Severity } from './incident-desk';

const colors = { critical: '#ff7d87', high: '#ffb772', medium: '#ead27b', low: '#7cdfc7' };

export function IncidentMap({ incidents, t, open }: { incidents: Incident[]; t: T; open: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const markers = verifiedMarkers(incidents);
  const mapMarkers = JSON.stringify(markers);

  useEffect(() => {
    let cancelled = false;
    if (!root.current) return;
    const container = root.current;
    void import('leaflet').then(L => {
      if (cancelled) return;
      const view = L.map(container, { scrollWheelZoom: false }).setView([22.075, 88.122], 13);
      map.current = view;
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(view);
      const list = JSON.parse(mapMarkers) as ReturnType<typeof verifiedMarkers>;
      for (const marker of list) {
        const label = document.createElement('span');
        label.textContent = marker.place.label;
        L.circleMarker([marker.place.lat, marker.place.lng], {
          radius: 9, fillColor: colors[marker.priority], color: '#14242e', weight: 2, fillOpacity: 0.95,
        }).addTo(view).bindTooltip(label);
      }
      if (list.length === 1) view.setView([list[0].place.lat, list[0].place.lng], 14);
      if (list.length > 1) view.fitBounds(L.latLngBounds(list.map(marker => [marker.place.lat, marker.place.lng])), { padding: [75, 75], maxZoom: 14 });
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, [mapMarkers]);

  return <div className="workspace-grid">
    <section className="panel map-panel">
      <div className="panel-heading"><div className="panel-icon"><MapPin size={20}/></div><div><h2>{t('map')}</h2><p>Operator-confirmed locations from the Haldia simulation catalog.</p></div></div>
      <div className="map-frame" ref={root} role="region" aria-label="Verified incident map"/>
      <p className="small muted map-foot">Basemap by OpenStreetMap. Coordinates are approximate reference points for the simulation.</p>
    </section>
    <section className="panel side-guide">
      <h2>{t('verified')} · {markers.length}</h2>
      {!markers.length && <p>{t('mapEmpty')}</p>}
      <ul className="plain-list">
        {markers.map(marker => <li key={marker.incidentId}><button className="map-place" onClick={() => open(marker.incidentId)}>
          <MapPin size={15}/><span>{marker.place.label}</span><Severity t={t} priority={marker.priority}/>
        </button></li>)}
      </ul>
    </section>
  </div>;
}
