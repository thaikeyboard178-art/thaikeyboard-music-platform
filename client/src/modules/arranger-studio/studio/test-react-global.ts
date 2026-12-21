import * as React from "react";
// The Studio files use the classic JSX transform; node-side render tests need React in scope.
(globalThis as { React?: typeof React }).React = React;
