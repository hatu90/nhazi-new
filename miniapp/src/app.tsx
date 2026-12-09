import { createRoot } from "react-dom/client";
import "zmp-ui/zaui.css";
import "@/css/app.css";
import { Providers } from "@/components/app";

createRoot(document.getElementById("app")!).render(<Providers />);
