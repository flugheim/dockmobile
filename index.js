// App-ens inngangspunkt. Bakgrunnsoppgavene (TaskManager/WorkManager) må være
// definert når JS-bundelen lastes – også når Android starter appen hodeløst i
// bakgrunnen uten å rende noen skjermer. `app/_layout.tsx` lastes ikke i den
// hodeløse kjøringen, så varselmodulen importeres her, før Expo Router.
import './src/state/notifications';
import 'expo-router/entry';
