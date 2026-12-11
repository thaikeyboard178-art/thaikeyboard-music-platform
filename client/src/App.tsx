import React, { Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "@/pages/Home";
import { getActiveTrainingModules } from "@/app/moduleRegistry";

import { academyPath, academyLessonRoute } from "@/modules/piano-academy/paths";
import { arrangerStudioPath } from "@/modules/arranger-studio/platform/paths";

const AcademyHome = React.lazy(() => import("@/modules/piano-academy/academy-home"));
const AcademyLesson = React.lazy(() => import("@/modules/piano-academy"));

const AdminPage = React.lazy(() => import("./features/admin/AdminPage"));
const MemberPage = React.lazy(() => import("./features/member/MemberPage"));
const ArrangerStudioPage = React.lazy(() => import("@/modules/arranger-studio/studio/ArrangerStudioPage"));

export function TrainingRouter() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path={academyPath}><Suspense fallback={<main>Đang mở khóa học…</main>}><AcademyHome /></Suspense></Route>
      <Route path={academyLessonRoute}><Suspense fallback={<main>Đang mở bài học…</main>}><AcademyLesson /></Suspense></Route>
      {getActiveTrainingModules().map(({ id, path, Page }) => (
        <Route key={id} path={path}>
          <Suspense fallback={<main className="module-main" aria-live="polite">Đang mở bài luyện…</main>}><Page /></Suspense>
        </Route>
      ))}
      <Route path="/admin/:section?"><Suspense fallback={<main className="module-main">Đang mở trang quản trị…</main>}><AdminPage /></Suspense></Route>
      <Route path="/member/:section?">{params => <Suspense fallback={<main className="module-main">Đang mở tài khoản…</main>}><MemberPage section={params.section || "overview"} /></Suspense>}</Route>
      <Route path={arrangerStudioPath}><Suspense fallback={<main className="module-main" aria-live="polite">Đang mở Arranger Studio…</main>}><ArrangerStudioPage /></Suspense></Route>
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <TrainingRouter />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
