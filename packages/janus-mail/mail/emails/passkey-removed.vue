<template>
  <NxLayout kind="security" :preheader="placeholder('preheader', t('passkey-removed.preheader', { passkey: placeholder('passkeyName') }))" :reason="t('passkey-removed.reason', { brand: brand.name })">
    <NxTypography variant="headline-small">{{ t('passkey-removed.title') }}</NxTypography>
    <NxTypography>{{ t('common.greeting', { name: placeholder('name') }) }}</NxTypography>
    <NxAlert variant="security" :title="t('passkey-removed.banner')" />
    <NxTypography>{{ t('passkey-removed.body', { passkey: placeholder('passkeyName'), when: placeholder('when'), brand: brand.name }) }}</NxTypography>
    <NxButton :href="placeholder('link')">{{ t('passkey-removed.action') }}</NxButton>
    <Spacer class="h-6" />
    <NxTypography variant="body-small" class="text-muted-foreground nx-dark-text-muted-foreground">
      {{ t('presets.link-fallback') }}
      <NxLink :href="placeholder('link')">{{ placeholder('link') }}</NxLink>
    </NxTypography>
  </NxLayout>
</template>
