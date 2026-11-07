<template>
  <NxLayout :preheader="t('passkey-removed.preheader', { passkey: placeholder('passkeyName') })">
    <NxTypography variant="headline-small">{{ t('passkey-removed.title') }}</NxTypography>
    <NxTypography>{{ t('common.greeting', { name: placeholder('name') }) }}</NxTypography>
    <NxBanner tone="warning" :title="t('passkey-removed.banner', { passkey: placeholder('passkeyName'), when: placeholder('when') })" />
    <NxTypography>{{ t('passkey-removed.body', { brand: brand.name }) }} {{ t('presets.not-you') }}</NxTypography>
    <NxButton :href="placeholder('link')">{{ t('passkey-removed.action') }}</NxButton>
    <Spacer class="h-6" />
    <NxTypography variant="body-small" class="text-muted-foreground">
      {{ t('presets.link-fallback') }}
      <NxLink :href="placeholder('link')">{{ placeholder('link') }}</NxLink>
    </NxTypography>
  </NxLayout>
</template>
