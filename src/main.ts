import { mount } from 'svelte';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/bricolage-grotesque';
import './styles.css';
import App from './interface/App.svelte';

mount(App, { target: document.getElementById('app')! });
