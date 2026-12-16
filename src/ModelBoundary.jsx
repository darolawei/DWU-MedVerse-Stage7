import React from 'react';
import {Html} from '@react-three/drei';

export default class ModelBoundary extends React.Component {
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (this.state.failed) {
      if (this.props.onError) return null;
      return <Html center><span className="tag" role="alert">
        Model failed to load. Choose another GLB or return to the reference model.
      </span></Html>;
    }
    return this.props.children;
  }
}
