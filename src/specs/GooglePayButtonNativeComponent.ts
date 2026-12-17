import type {HostComponent, ViewProps} from 'react-native';
import {codegenNativeComponent} from 'react-native';

export interface NativeProps extends ViewProps {
  allowedPaymentMethods?: string;
  buttonType?: string;
  buttonStyle?: string;
}

export default codegenNativeComponent<NativeProps>('HyperswitchGooglePayButton', {
  excludedPlatforms: ['iOS'],
}) as HostComponent<NativeProps>;
