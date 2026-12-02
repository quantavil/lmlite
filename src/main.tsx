import { render } from "preact";
import { App } from "./app";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/table.css";

render(<App />, document.getElementById("app")!);
