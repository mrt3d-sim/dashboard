import { IncidentControls } from './IncidentControls';
import { TimeControls } from './TimeControls';

export function ControlsPanel() {
  return (
    <div className="controls-body">
      <TimeControls />
      <IncidentControls />
    </div>
  );
}
