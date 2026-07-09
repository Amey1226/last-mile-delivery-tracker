"use client";

import { useCallback, useEffect, useState } from "react";
import { Shell, useSession } from "@/components/shell";
import { Button, Card, ErrorNote, Eyebrow, Input, Label, Select, Spinner } from "@/components/ui";
import { api, inr, type AreaRef, type ZoneRef } from "@/lib/client";

interface ZoneRow extends ZoneRef {
  _count?: { areas: number; agents: number };
}

interface RateCardRow {
  id: string;
  orderType: "B2B" | "B2C";
  rateType: "INTRA" | "INTER";
  perKgRate: string | number;
  baseRate: string | number | null;
}

interface SurchargeRow {
  id: string;
  orderType: "B2B" | "B2C";
  amount: string | number;
}

export default function AdminConfigPage() {
  const session = useSession(["ADMIN"]);
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [areas, setAreas] = useState<AreaRef[]>([]);
  const [cards, setCards] = useState<RateCardRow[]>([]);
  const [surcharges, setSurcharges] = useState<SurchargeRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const [zoneForm, setZoneForm] = useState({ name: "", code: "" });
  const [areaForm, setAreaForm] = useState({ name: "", pincode: "", zoneId: "" });
  const [cardEdits, setCardEdits] = useState<Record<string, { perKgRate: string; baseRate: string }>>({});
  const [surchargeEdits, setSurchargeEdits] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    return Promise.all([
      api<ZoneRow[]>("/api/zones"),
      api<AreaRef[]>("/api/areas"),
      api<RateCardRow[]>("/api/rate-cards"),
      api<SurchargeRow[]>("/api/cod-surcharges"),
    ])
      .then(([z, a, c, s]) => {
        setZones(z);
        setAreas(a);
        setCards(c);
        setSurcharges(s);
        setLoaded(true);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : "Failed to load");
      });
  }, []);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  async function run(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  }

  if (!session || !loaded) return <Spinner />;

  return (
    <Shell session={session}>
      <h1 className="mb-6 text-xl font-semibold tracking-tight">Zones & rates</h1>
      <ErrorNote>{error}</ErrorNote>

      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        {/* Zones */}
        <Card>
          <Eyebrow>Zones</Eyebrow>
          <ul className="mb-4 divide-y divide-line">
            {zones.map((z) => (
              <li key={z.id} className="flex items-baseline gap-3 py-2 text-sm">
                <span className="font-mono text-xs font-semibold">{z.code}</span>
                <span>{z.name}</span>
                <span className="ml-auto text-xs text-ink-soft">
                  {z._count?.areas ?? 0} areas · {z._count?.agents ?? 0} agents
                </span>
              </li>
            ))}
          </ul>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => api("/api/zones", { method: "POST", json: zoneForm })).then(() =>
                setZoneForm({ name: "", code: "" }),
              );
            }}
          >
            <div className="flex-1">
              <Label htmlFor="zoneName">Zone name</Label>
              <Input
                id="zoneName"
                required
                minLength={2}
                value={zoneForm.name}
                onChange={(e) => setZoneForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="w-28">
              <Label htmlFor="zoneCode">Code</Label>
              <Input
                id="zoneCode"
                required
                minLength={2}
                maxLength={10}
                value={zoneForm.code}
                onChange={(e) => setZoneForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              />
            </div>
            <Button type="submit">Add zone</Button>
          </form>
        </Card>

        {/* Areas */}
        <Card>
          <Eyebrow>Area → zone mapping</Eyebrow>
          <ul className="mb-4 max-h-56 divide-y divide-line overflow-y-auto">
            {areas.map((a) => (
              <li key={a.id} className="flex items-baseline gap-3 py-2 text-sm">
                <span className="font-mono text-xs">{a.pincode}</span>
                <span>{a.name}</span>
                <span className="ml-auto font-mono text-xs text-ink-soft">{a.zone?.code}</span>
              </li>
            ))}
          </ul>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => api("/api/areas", { method: "POST", json: areaForm })).then(() =>
                setAreaForm({ name: "", pincode: "", zoneId: "" }),
              );
            }}
          >
            <div className="flex-1 min-w-32">
              <Label htmlFor="areaName">Area name</Label>
              <Input
                id="areaName"
                required
                minLength={2}
                value={areaForm.name}
                onChange={(e) => setAreaForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="w-28">
              <Label htmlFor="areaPincode">Pincode</Label>
              <Input
                id="areaPincode"
                required
                minLength={4}
                maxLength={10}
                value={areaForm.pincode}
                onChange={(e) => setAreaForm((f) => ({ ...f, pincode: e.target.value }))}
              />
            </div>
            <div className="w-36">
              <Label htmlFor="areaZone">Zone</Label>
              <Select
                id="areaZone"
                required
                value={areaForm.zoneId}
                onChange={(e) => setAreaForm((f) => ({ ...f, zoneId: e.target.value }))}
              >
                <option value="">Choose…</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit">Map area</Button>
          </form>
        </Card>

        {/* Rate cards */}
        <Card>
          <Eyebrow>Rate cards (per kg)</Eyebrow>
          <div className="space-y-3">
            {cards.map((c) => {
              const edit = cardEdits[c.id] ?? {
                perKgRate: String(Number(c.perKgRate)),
                baseRate: c.baseRate == null ? "" : String(Number(c.baseRate)),
              };
              return (
                <form
                  key={c.id}
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(() =>
                      api("/api/rate-cards", {
                        method: "PUT",
                        json: {
                          orderType: c.orderType,
                          rateType: c.rateType,
                          perKgRate: Number(edit.perKgRate),
                          baseRate: edit.baseRate === "" ? null : Number(edit.baseRate),
                        },
                      }),
                    );
                  }}
                >
                  <span className="w-24 font-mono text-xs font-semibold">
                    {c.orderType} {c.rateType}
                  </span>
                  <div className="w-28">
                    <Label htmlFor={`rate-${c.id}`}>₹/kg</Label>
                    <Input
                      id={`rate-${c.id}`}
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={edit.perKgRate}
                      onChange={(e) =>
                        setCardEdits((m) => ({ ...m, [c.id]: { ...edit, perKgRate: e.target.value } }))
                      }
                    />
                  </div>
                  <div className="w-28">
                    <Label htmlFor={`base-${c.id}`}>Base ₹ (opt.)</Label>
                    <Input
                      id={`base-${c.id}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={edit.baseRate}
                      onChange={(e) =>
                        setCardEdits((m) => ({ ...m, [c.id]: { ...edit, baseRate: e.target.value } }))
                      }
                    />
                  </div>
                  <Button type="submit" variant="quiet">
                    Save
                  </Button>
                </form>
              );
            })}
          </div>
        </Card>

        {/* COD surcharges */}
        <Card>
          <Eyebrow>COD surcharges</Eyebrow>
          <div className="space-y-3">
            {surcharges.map((s) => {
              const edit = surchargeEdits[s.id] ?? String(Number(s.amount));
              return (
                <form
                  key={s.id}
                  className="flex items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(() =>
                      api("/api/cod-surcharges", {
                        method: "PUT",
                        json: { orderType: s.orderType, amount: Number(edit) },
                      }),
                    );
                  }}
                >
                  <span className="w-24 font-mono text-xs font-semibold">{s.orderType}</span>
                  <div className="w-32">
                    <Label htmlFor={`cod-${s.id}`}>Amount (₹)</Label>
                    <Input
                      id={`cod-${s.id}`}
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={edit}
                      onChange={(e) => setSurchargeEdits((m) => ({ ...m, [s.id]: e.target.value }))}
                    />
                  </div>
                  <Button type="submit" variant="quiet">
                    Save
                  </Button>
                  <span className="ml-auto text-xs text-ink-soft">currently {inr(Number(s.amount))}</span>
                </form>
              );
            })}
          </div>
        </Card>
      </div>
    </Shell>
  );
}
