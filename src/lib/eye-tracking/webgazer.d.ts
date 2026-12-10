declare module 'webgazer' {
  export interface WebGazerData {
    x: number;
    y: number;
  }

  export interface WebGazerInstance {
    params?: {
      faceMeshSolutionPath?: string;
    };
    setRegression(name: string): WebGazerInstance;
    setTracker?(name: string): WebGazerInstance;
    applyKalmanFilter?(enable: boolean): WebGazerInstance;
    removeMouseEventListeners?(): WebGazerInstance;
    clearData?(): void;
    saveDataAcrossSessions(save: boolean): WebGazerInstance;
    showVideoPreview(show: boolean): WebGazerInstance;
    showFaceOverlay(show: boolean): WebGazerInstance;
    showFaceFeedbackBox(show: boolean): WebGazerInstance;
    showPredictionPoints(show: boolean): WebGazerInstance;
    setGazeListener(
      listener: (data: WebGazerData | null, elapsedTime: number) => void
    ): WebGazerInstance;
    clearGazeListener(): WebGazerInstance;
    recordScreenPosition(x: number, y: number, eventType?: string): WebGazerInstance;
    begin(): Promise<WebGazerInstance>;
    pause(): WebGazerInstance;
    resume(): WebGazerInstance;
    end(): void;
  }

  const webgazer: WebGazerInstance;
  export default webgazer;
}
