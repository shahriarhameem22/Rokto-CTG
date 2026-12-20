"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { useLang } from "./providers";

/** Real street map. Pins mark the centre of a neighbourhood, never an address. */
export default function AreaMap({ points, label }) {
  const { t } = useLang();
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const key = JSON.stringify(points);

  useEffect(() => {
    let stopped = false;
    import("leaflet").then(({ default: L }) => {
      if (stopped || !box.current) return;
      if (!map.current) {
        map.current = L.map(box.current, { scrollWheelZoom: false }).setView([22.345, 91.82], 12);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 17, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
      layer.current.clearLayers();
      const list = JSON.parse(key);
      for (const p of list) {
        const tag = document.createElement("span");
        tag.className = `pin ${p.urgent ? "urgent" : ""}`;
        tag.textContent = p.text;
        const marker = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "", html: tag, iconSize: [48, 48], iconAnchor: [24, 24] }), title: p.title, alt: p.title }).addTo(layer.current);
        const popup = document.createElement("div");
        popup.textContent = p.title;
        if (p.href) {
          const a = document.createElement("a");
          a.href = p.href; a.textContent = p.linkText; a.style.display = "block";
          popup.append(a);
        }
        marker.bindPopup(popup);
      }
      if (list.length) map.current.fitBounds(list.map((p) => [p.lat, p.lng]), { padding: [60, 60], maxZoom: 13 });
    });
    return () => { stopped = true; };
  }, [key]);
  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  return <figure className="map"><div ref={box} role="region" aria-label={label} /><figcaption>{t("Pins show the neighbourhood only, not an address.", "পিন শুধু এলাকা দেখায়, ঠিকানা নয়।")}</figcaption></figure>;
}
