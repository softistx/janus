<template>
  <NxLayout kind="success" :preheader="placeholder('preheader', t('passkey-added.preheader', { passkey: placeholder('passkeyName') }))" :reason="t('passkey-added.reason', { brand: brand.name })">
    <NxTypography variant="headline-small">{{ t('passkey-added.title') }}</NxTypography>
    <NxTypography>{{ t('common.greeting', { name: placeholder('name') }) }}</NxTypography>
    <NxTypography>{{ t('passkey-added.banner', { passkey: placeholder('passkeyName'), when: placeholder('when') }) }}</NxTypography>
    <NxTypography>{{ t('passkey-added.body', { brand: brand.name }) }}</NxTypography>
    <NxAlert variant="security" :lead="has('presets.not-you-lead') ? t('presets.not-you-lead') : undefined" :description="has('presets.not-you-lead') ? t('presets.not-you-action') : t('presets.not-you')" />
    <NxButton :href="placeholder('link')">{{ t('passkey-added.action') }}</NxButton>
    <Spacer class="h-6" />
    <NxTypography variant="body-small" class="text-muted-foreground nx-dark-text-muted-foreground">
      {{ t('presets.link-fallback') }}
      <NxLink :href="placeholder('link')">{{ placeholder('link') }}</NxLink>
    </NxTypography>
  </NxLayout>
</template>
