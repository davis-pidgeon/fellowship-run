import { StravaConnectButton } from "../components/StravaConnectButton";

export default function Login() {
  return (
    <div className="centered">
      <h1>The Fellowship's Run</h1>
      <p>Run from the Shire to Mount Doom.</p>
      <StravaConnectButton label="Connect with Strava" />
    </div>
  );
}
