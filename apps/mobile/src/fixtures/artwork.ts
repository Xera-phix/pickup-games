const artwork = {
  wingspan: require('../../assets/images/events/wingspan.jpg'),
  azul: require('../../assets/images/events/azul.jpg'),
  cascadia: require('../../assets/images/events/cascadia.jpg'),
  arkNova: require('../../assets/images/events/ark-nova.jpg'),
  clocktower: require('../../assets/images/events/clocktower.jpg'),
  heat: require('../../assets/images/events/heat.jpg'),
};

export function getEventArtwork(imageKey: string) {
  return artwork[imageKey as keyof typeof artwork] ?? artwork.wingspan;
}