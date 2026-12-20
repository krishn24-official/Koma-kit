import { useEffect, useRef } from 'react';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { openEditor, registerPicturePicker, registerPictureUpload } from '@/store/navigation';

/** The file picker behind "From my pictures", wherever it's chosen (Home, menu, search). */
export function PicturePicker() {
  const inputRef = useRef<HTMLInputElement>(null);
  const { uploadMany } = useMediaUpload();
  useEffect(() => {
    registerPicturePicker(() => inputRef.current?.click());
    return () => registerPicturePicker(null);
  }, []);
  useEffect(() => {
    registerPictureUpload((files) => {
      openEditor('layout');
      void uploadMany(files);
    });
    return () => registerPictureUpload(null);
  }, [uploadMany]);
  return (
    <HiddenFileInput
      ref={inputRef}
      multiple
      onFiles={(files) => {
        openEditor('layout');
        void uploadMany(files);
      }}
    />
  );
}
