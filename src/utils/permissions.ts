import * as ImagePicker from 'expo-image-picker';
import * as Camera from 'expo-camera';

export const requestCameraPermissions = async () => {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  return status === 'granted';
};

export const requestMediaLibraryPermissions = async () => {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return status === 'granted';
};

export const getCameraPermissions = async () => {
  const { status } = await ImagePicker.getCameraPermissionsAsync();
  return status === 'granted';
};

export const getMediaLibraryPermissions = async () => {
  const { status } = await ImagePicker.getMediaLibraryPermissionsAsync();
  return status === 'granted';
};