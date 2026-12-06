"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type MapPosition = [longitude: number, latitude: number];
export type MapRing = MapPosition[];
export type MapPolygon = MapRing[];
export type MapMultiPolygon = MapPolygon[];
export type AdminMapMarker = { id: string; position: MapPosition; kind: "home" | "truck" | "area" | "pickup"; title: string };

export function toMapPosition(longitude: unknown, latitude: unknown): MapPosition | null {
  if (longitude === null || longitude === undefined || longitude === "" || latitude === null || latitude === undefined || latitude === "") return null;
  const lng = Number(longitude), lat = Number(latitude);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90 || (lng === 0 && lat === 0)) return null;
  return [lng, lat];
}

type AdminMapProps = {
  label: string;
  height?: number;
  markers?: AdminMapMarker[];
  route?: MapPosition[];
  routes?: MapPosition[][];
  traveledRoutes?: MapPosition[][];
  outlines?: MapMultiPolygon[];
  draft?: MapPosition[];
  center?: MapPosition;
  zoom?: number;
  selectable?: boolean;
  onPoint?: (position: MapPosition) => void;
};

const mapDocument = `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="">
<style>
html,body,#map{width:100%;height:100%;margin:0;overflow:hidden;background:#e7ebe6}body{font:12px Arial,sans-serif}.leaflet-container{font:12px Arial,sans-serif}.leaflet-control-zoom a{color:#254d32!important}.leaflet-control-attribution{font-size:9px!important}.leaflet-div-icon{background:transparent;border:0}.wc-marker-group{display:flex;align-items:center;justify-content:center;gap:2px;width:max-content;min-width:30px;height:34px;padding:0 2px}.wc-marker{width:30px;height:30px;border:2px solid #fff;border-radius:50%;display:grid;place-items:center;box-sizing:border-box;color:#fff;box-shadow:0 1px 5px #24352b66}.wc-marker svg{width:18px;height:18px;display:block;fill:#fff}.wc-truck{background:#315e84}.wc-home{background:#254d32}.wc-area{background:#b45b37}.wc-pickup{background:#78966d}.leaflet-tooltip.wc-tooltip{max-width:230px;white-space:normal;line-height:1.4;border:1px solid #dce5da;border-radius:2px;color:#24352b;box-shadow:0 2px 8px #24352b22}
</style></head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
<script>
(function(){
function send(type,payload){parent.postMessage({source:'waste-admin-map',type:type,...payload},'*')}
if(!window.L){window.__wcMapError='Map tiles could not load. Check your internet connection.';send('error',{message:window.__wcMapError});return}
var L=window.L,map=L.map('map',{doubleClickZoom:false}).setView([10.7178,123.8261],13),layers=L.layerGroup().addTo(map),data={};
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
function latlng(p){return [p[1],p[0]]}
function apply(d){data=d||{};layers.clearLayers();var points=[];
(data.outlines||[]).forEach(function(multi){(multi||[]).forEach(function(polygon){try{var rings=polygon.map(function(ring){return ring.map(latlng)});L.polygon(rings,{color:'#254d32',weight:2,fillColor:'#78966d',fillOpacity:.2,interactive:false}).addTo(layers);polygon.forEach(function(ring){ring.forEach(function(p){points.push(latlng(p))})})}catch(_){}})});
if(data.draft&&data.draft.length){var draft=data.draft.map(latlng);points=points.concat(draft);if(draft.length>1)L.polyline(draft,{color:'#254d32',weight:3,dashArray:'7 5',interactive:false}).addTo(layers);data.draft.forEach(function(p,i){L.circleMarker(latlng(p),{radius:5,color:'#fff',weight:2,fillColor:'#254d32',fillOpacity:1,interactive:false}).bindTooltip('Boundary point '+(i+1)).addTo(layers)})}
(data.routes|| (data.route?[data.route]:[])).forEach(function(line){if(!line||!line.length)return;var path=line.map(latlng);points=points.concat(path);if(path.length>1){L.polyline(path,{color:'#fff',weight:7,opacity:.9,interactive:false}).addTo(layers);L.polyline(path,{color:'#315e84',weight:3,interactive:false}).addTo(layers)}});
(data.traveledRoutes||[]).forEach(function(line){if(!line||!line.length)return;var path=line.map(latlng);points=points.concat(path);if(path.length>1){L.polyline(path,{color:'#fff',weight:8,opacity:.95,interactive:false}).addTo(layers);L.polyline(path,{color:'#254d32',weight:4,opacity:.95,interactive:false}).addTo(layers)}});
(function(){var groups={};(data.markers||[]).forEach(function(m){if(!m.position||!Number.isFinite(m.position[0])||!Number.isFinite(m.position[1]))return;var key=m.position[0].toFixed(5)+','+m.position[1].toFixed(5);(groups[key]||(groups[key]=[])).push(m)});var bin='<path d="M6 7h12l-1 13H7L6 7zm3-3h6l1 2H8l1-2zm-4 2h14v2H5V6z"/>';var truck='<path d="M2 5h13v10H2V5zm14 3h4l3 4v3h-7V8z"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>';Object.keys(groups).forEach(function(key){var group=groups[key],m=group[0],p=latlng(m.position);points.push(p);var badges=group.map(function(item){var shape=item.kind==='truck'?truck:bin;return '<span class="wc-marker wc-'+item.kind+'" aria-hidden="true"><svg viewBox="0 0 24 24">'+shape+'</svg></span>'}).join('');var width=Math.max(34,group.length*32+2);var icon=L.divIcon({className:'',iconSize:[width,34],iconAnchor:[width/2,17],html:'<span class="wc-marker-group">'+badges+'</span>'});var marker=L.marker(p,{icon:icon,title:group.map(function(item){return item.title||''}).filter(Boolean).join(' · ')}).addTo(layers);var titles=group.map(function(item){return item.title||''}).filter(Boolean);if(titles.length){var tip=document.createElement('span');tip.textContent=titles.join(' · ');marker.bindTooltip(tip,{className:'wc-tooltip',direction:'top',offset:[0,-14]})}})})();
var bounds=data.bounds;if(bounds&&bounds.length===2){map.fitBounds([latlng(bounds[0]),latlng(bounds[1])],{padding:[24,24],maxZoom:17})}else if(points.length>1){map.fitBounds(L.latLngBounds(points),{padding:[24,24],maxZoom:17})}else if(points.length===1){map.setView(points[0],data.zoom||16)}else{var center=data.center?latlng(data.center):[10.7178,123.8261];map.setView(center,data.zoom||12)}
setTimeout(function(){map.invalidateSize()},80)}
map.on('dblclick',function(e){if(data.selectable)send('point',{coordinates:[e.latlng.lng,e.latlng.lat]})});
var lastTap=null;map.getContainer().addEventListener('touchend',function(e){if(!data.selectable||!e.changedTouches||!e.changedTouches.length)return;var t=e.changedTouches[0],now=Date.now(),prior=lastTap;lastTap={time:now,x:t.clientX,y:t.clientY};if(prior&&now-prior.time<550&&Math.hypot(t.clientX-prior.x,t.clientY-prior.y)<42){lastTap=null;var rect=map.getContainer().getBoundingClientRect(),point=map.containerPointToLatLng([t.clientX-rect.left,t.clientY-rect.top]);send('point',{coordinates:[point.lng,point.lat]})}},{passive:true});
window.addEventListener('message',function(e){if(e.source!==parent||!e.data||e.data.source!=='waste-admin-map')return;if(e.data.type==='set-data')apply(e.data.data)});
window.addEventListener('load',function(){setTimeout(function(){map.invalidateSize();send('ready',{})},100)});send('ready',{});
})();
</script></body></html>`;

export default function AdminMap({ label, height = 300, markers = [], route = [], routes = [], traveledRoutes = [], outlines = [], draft = [], center, zoom, selectable = false, onPoint }: AdminMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const serialized = useMemo(() => JSON.stringify({ markers, route, routes, traveledRoutes, outlines, draft, center, zoom, selectable }), [markers, route, routes, traveledRoutes, outlines, draft, center, zoom, selectable]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.data?.source !== "waste-admin-map") return;
      if (event.data.type === "ready") setReady(true);
      if (event.data.type === "error") setError(String(event.data.message || "The map could not be loaded."));
      if (event.data.type === "point" && Array.isArray(event.data.coordinates) && event.data.coordinates.every(Number.isFinite)) {
        onPoint?.(event.data.coordinates as MapPosition);
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [onPoint]);

  useEffect(() => {
    if (!ready) return;
    frame.current?.contentWindow?.postMessage({ source: "waste-admin-map", type: "set-data", data: JSON.parse(serialized) }, "*");
  }, [ready, serialized]);

  return <div className="admin-map-frame" style={{ height }}>
    <iframe ref={frame} title={label} srcDoc={mapDocument} sandbox="allow-scripts allow-same-origin" onLoad={(event) => { setReady(true); const child = event.currentTarget.contentWindow as (Window & { __wcMapError?: string }) | null; if (child?.__wcMapError) setError(child.__wcMapError); }} />
    {error && <div className="admin-map-error" role="status">{error}</div>}
  </div>;
}
