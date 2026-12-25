"use client";

import { AdminState, AdminPanel } from "./admin-operations-parts";
import { useAdminData } from "./use-admin-operations-data";

type SettingsData = {
  application: { name: string; environment: string };
  services: Record<string, string>;
  policies: Record<string, string>;
};
export function AdminSettings() {
  const state = useAdminData<SettingsData>("/settings");
  return (
    <AdminState
      authLoaded={state.authLoaded}
      signedIn={state.signedIn}
      busy={state.busy}
      error={state.error}
    >
      {state.data && (
        <div className="aops-stack">
          <AdminPanel title="Application status">
            <p>
              <b>{state.data.application.name}</b> · {state.data.application.environment}
            </p>
            <div className="aops-settings-grid">
              {Object.entries(state.data.services).map(([name, status]) => (
                <article key={name}>
                  <strong>{name.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ")}</strong>
                  <p>{status}</p>
                </article>
              ))}
            </div>
          </AdminPanel>
          <AdminPanel title="Active platform policies">
            <dl className="aops-policies">
              {Object.entries(state.data.policies).map(([name, policy]) => (
                <div key={name}>
                  <dt>{name.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ")}</dt>
                  <dd>{policy}</dd>
                </div>
              ))}
            </dl>
          </AdminPanel>
          <p className="aops-hint">
            This project does not yet store editable platform settings. Secret values are never
            returned to the browser.
          </p>
        </div>
      )}
    </AdminState>
  );
}
