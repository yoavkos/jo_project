// The web app's entry point: finish a sign-in that just came back from Google, then show the app.
import "flatpickr/dist/flatpickr.min.css";
import "../../static/style.css";
import "./web.css";
import { render } from "preact";
import { App } from "./app/App";
import { finishSignIn } from "./auth";
import { keepUpToDate } from "./update";

const signInError = finishSignIn();
render(<App signInError={signInError} />, document.getElementById("app")!);
keepUpToDate();
